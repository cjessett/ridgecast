"""Private EJ morning forecast comparison. Only HRRR is read by default."""
import argparse
import csv
import datetime as dt
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess
from zoneinfo import ZoneInfo
import numpy as np
import numcodecs
import requests

PT = ZoneInfo("America/Los_Angeles")
ROOT = Path(__file__).resolve().parents[1]


def flights(path):
    days = {}
    with open(path, encoding="utf-8-sig") as stream:
        for row in csv.DictReader(stream):
            if row["Takeoff name"] != "EJ Bowl":
                continue
            date = dt.datetime.strptime(row["Date"], "%b %d, %Y").date()
            pair = float(row["Max altitude (ft)"]), float(row["Max lift (m/s)"])
            days[date] = tuple(map(max, zip(days.get(date, pair), pair)))
    return days


def hrrr(date):
    # HRRR i=226, j=462. Zarr chunks are 150x150, first forecast is +1 h.
    key = date.strftime("%Y%m%d")
    url = (f"https://hrrrzarr.s3.amazonaws.com/sfc/{key}/{key}_12z_fcst.zarr/"
           "surface/HPBL/surface/HPBL/0.3.1")
    for attempt in range(3):
        try:
            response = requests.get(url, timeout=35)
            response.raise_for_status()
            buf = numcodecs.blosc.decompress(response.content)
            if len(buf) not in (48*150**2*2, 48*150**2*4):
                raise ValueError("Unexpected HRRR chunk size")
            data = np.frombuffer(buf, dtype="<f4" if len(buf)==48*150**2*4 else "<f2")
            col = data.reshape(48,150,150)[:,12,76].astype(float)
            noon = dt.datetime.combine(date, dt.time(12), PT).astimezone(dt.timezone.utc).hour
            vals = col[noon-16:noon-9:3]  # 09, 12, 15 Pacific
            if np.all(np.isfinite(vals) & (vals>=0) & (vals<10000)):
                return vals.tolist()
        except (ValueError, RuntimeError, requests.RequestException):
            continue
    return None


def archive_row(surface, air, date, depths):
    import weathernext as wn
    init = np.datetime64(str(date)+"T12:00:00")
    now = dt.datetime.combine(date, dt.time(13), dt.timezone.utc)
    if init not in wn.runs(surface, now) or init not in wn.runs(air, now):
        return None
    hour = dt.datetime.combine(date, dt.time(12), PT).astimezone(dt.timezone.utc).hour-12
    # Select only the launch cell and leads surrounding noon.
    point = wn.SITES["sb"][0]
    def cell(ds):
        y,x = wn.grid_index(ds,point)
        return ds.isel(lat=[y],lon=[x])
    sf = wn.crop(cell(surface),init,["temperature_2m_mean","dewpoint_temperature_2m_mean",wn.SOLAR,wn.DIRECT],[hour])
    upper = wn.crop(cell(air),init,["geopotential","temperature","specific_humidity"],[6,12],upper=True)
    def value(name):
        return wn.num(sf[name].item())
    a,b = upper.isel(lead_time=0),upper.isel(lead_time=1)
    levels = a+(b-a)*((hour-6)/6)
    profile = [[wn.num(z/9.80665),wn.num(t)] for z,t in zip(levels.geopotential.values.flat,levels.temperature.values.flat)]
    humidity = [[int(p),wn.num(q)] for p,q in zip(levels.level.values, levels.specific_humidity.values.flat)]
    solar = value(wn.SOLAR)
    direct = value(wn.DIRECT)
    return dict(temp=value("temperature_2m_mean"),dew=value("dewpoint_temperature_2m_mean"),
                solar=None if solar is None else solar/3600,profile=profile,depth=depths[1],
                humidity=humidity,time=str(date)+f"T{12+hour}:00Z",direct=None if direct is None else direct/3600)


def auc(values, labels):
    x = np.array(values)
    positive, negative = x[labels],x[~labels]
    if not len(positive) or not len(negative):
        return None
    delta = positive[:,None]-negative
    return round(float(np.mean((delta>0)+.5*(delta==0))),3)


def report(days, rows):
    for label, select in [('through 2024',lambda d:d.year<=2024),('2025 onward',lambda d:d.year>=2025),('all',lambda d:True)]:
        dates = [d for d in rows if select(d) and all(v is not None for v in rows[d].values())]
        if not dates:
            continue
        alt,lift = np.array([days[d] for d in dates]).T
        print(label,len(dates),'days',int(sum(alt>=5000)),'at least 5000 ft')
        for metric in rows[dates[0]]:
            x = [rows[d][metric] for d in dates]
            print(metric, 'AUC 5000 ft',auc(x,alt>=5000),'AUC CSV max lift >= 4 m/s',auc(x,lift>=4))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv")
    parser.add_argument("--billing-project",help="Explicitly opt into Requester Pays WeatherNext reads")
    parser.add_argument("--limit",type=int,default=1,help="Maximum Google cycles, newest first")
    args = parser.parse_args()
    days = flights(args.csv)
    dates = sorted(days, reverse=True)
    print(len(days),'EJ days;',sum(d.year>=2024 for d in days),'within WeatherNext archive years')
    if args.billing_project:
        dates = [d for d in dates if d.year>=2024][:max(0,args.limit)]
    with ThreadPoolExecutor(8) as pool:
        depths = {d:v for d,v in zip(dates,pool.map(hrrr,dates)) if v is not None}
    print('Missing HRRR days',len(dates)-len(depths))
    report(days,{d:dict(noon=v[1],growth=v[1]-v[0],peak=max(v)) for d,v in depths.items()})
    if not args.billing_project or not depths:
        return
    from obstore.auth.google import GoogleCredentialProvider
    import weathernext as wn
    provider = GoogleCredentialProvider()
    surface,air = wn.open_group(provider),wn.open_group(provider,args.billing_project)
    rows = {}
    for date in [d for d in depths if d.year>=2024][:args.limit]:
        row = archive_row(surface,air,date,depths[date])
        if row:
            rows[date] = row
    if not rows:
        raise SystemExit("No matching WeatherNext runs.")
    results = json.loads(subprocess.check_output(["node","scripts/lift_replay.mjs"],cwd=ROOT,
                         input=json.dumps(list(rows.values()),allow_nan=False).encode()))
    print('WeatherNext matched',len(rows),'cycles. Only complete pairs enter comparison.')
    report(days,dict(zip(rows,results)))


if __name__ == "__main__":
    main()
