"""Export a private WeatherNext 3 point forecast for Ridgecast. Never writes credentials."""
import argparse
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
import json
import re

import numpy as np
import xarray as xr

PT = ZoneInfo("America/Los_Angeles")
UTC = timezone.utc
# Correspond to launch, town/LZ and low-altitude sampling point in src/weather.js.
SITES = {
    "sb": ((34.4944, -119.7125), (34.4208, -119.6982), (34.450, -119.714)),
    "ojai": ((34.486, -119.291), (34.4488, -119.2429), None),
    "pine": ((34.636, -119.306), (34.561, -119.167), (34.561, -119.167)),
}
SURFACE = ["wind_speed_10m_mean", "wind_direction_10m_mean", "temperature_2m_mean"]
SOLAR = "surface_solar_radiation_downwards_1hr_mean"
DIRECT = "total_sky_direct_solar_radiation_at_surface_1hr_mean"
AIR = ["geopotential", "u_component_of_wind", "v_component_of_wind", "temperature"]


def open_group(provider, project=None):
    from obstore.store import GCSStore
    from zarr.storage import ObjectStore
    bucket = "weathernext_3_0_0_" + ("ensembles" if project else "statistics")
    options = {"default_headers": {"x-goog-user-project": project}} if project else {}
    store = GCSStore(bucket, prefix="zarr/predictions.zarr", credential_provider=provider,
                     client_options=options)
    return xr.open_zarr(ObjectStore(store, read_only=True), group="res_0p25" if project else "res_0p1",
                        consolidated=True, chunks=None, decode_timedelta=True)


def runs(ds, now):
    # The preallocated time axis includes empty future runs. Even "processed"
    # interim runs are empty aloft. Only the 360-hour cycles serve all seven days.
    times = ds.init_time.values.astype("datetime64[s]")
    ready = np.asarray(ds.is_processed.values) == 1
    long_range = ds.max_lead_hours.values == np.timedelta64(360, "h")
    stop = np.datetime64(now.astimezone(UTC).replace(tzinfo=None), "s")
    return set(times[ready & long_range & (times <= stop) & (times > stop - np.timedelta64(24, "h"))])


def grid_index(ds, point):
    return (int(np.abs(ds.lat.values-point[0]).argmin()),
            int(np.abs(ds.lon.values-(point[1] % 360)).argmin()))


def crop(ds, init, variables, hours, upper=False):
    # Read a tight box once for all sites. Select leads and levels before loading.
    cells = [grid_index(ds, p) for group in SITES.values() for p in group if p]
    ys, xs = zip(*cells)
    coords = dict(init_time=init, lead_time=np.array(sorted(hours), dtype="timedelta64[h]"))
    if upper:
        coords["level"] = [1000, 925, 850, 700, 600, 500]
    box = ds[variables].sel(**coords).isel(lat=slice(min(ys), max(ys)+1), lon=slice(min(xs), max(xs)+1))
    box.load()
    if upper:
        if box.sizes.get("sample") != 64:
            raise ValueError("Expected the 64-member WeatherNext 3 ensemble")
        box = box.mean("sample", skipna=False)
    return box


def num(value):
    x = float(value)
    return round(x, 5) if np.isfinite(x) else None


def profile(box, point, lead):
    y, x = grid_index(box, point)
    col = box.isel(lat=y, lon=x)
    return interpolate_column(col, lead)


def interpolate_column(col, lead):
    lo, rem = divmod(lead, 6)
    a = col.sel(lead_time=np.timedelta64(lo*6, "h"))
    if rem:
        b = col.sel(lead_time=np.timedelta64((lo+1)*6, "h"))
        a = a + (b-a)*(rem/6)
    return a


def wind_column(a):
    return [[num(z/9.80665), num(u), num(v), num(t)]
            for z, u, v, t in zip(*(a[name].values for name in AIR))]


def extract(surface, air=None, now=None):
    now = now or datetime.now(UTC)
    available = runs(surface, now)
    if air is not None:
        available &= runs(air, now)
    if not available:
        raise ValueError("No common, complete 15-day cycle in the last 24 hours")
    init = max(available)
    start = datetime.fromtimestamp(int(init.astype(int)), UTC)
    local = now.astimezone(PT).replace(minute=0, second=0, microsecond=0)
    hours = {}
    for i in range(7):
        for h in (9, 12, 15):
            time = (local + timedelta(days=i)).replace(hour=h).astimezone(UTC)
            lead = int((time-start).total_seconds() // 3600)
            if lead > 0:
                hours[lead] = time.isoformat().replace("+00:00", "Z")
    variables = SURFACE + (["dewpoint_temperature_2m_mean", SOLAR] + ([DIRECT] if DIRECT in surface else []) if air is not None else [])
    surf = crop(surface, init, variables, hours)
    if air is not None:
        steps = {n for h in hours for n in (h//6*6, (h+5)//6*6) if n >= 6}
        upper = crop(air, init, AIR + (["specific_humidity"] if "specific_humidity" in air else []), steps, upper=True)
    sites = {}
    for site, (launch, town, low) in SITES.items():
        rows = []
        for h, time in hours.items():
            hour = surf.sel(lead_time=np.timedelta64(h, "h"))
            here = hour.sel(lat=launch[0], lon=launch[1] % 360, method="nearest")
            base = hour.sel(lat=town[0], lon=town[1] % 360, method="nearest")
            row = dict(time=time, speed=num(here.wind_speed_10m_mean.item()),
                       direction=num(here.wind_direction_10m_mean.item()),
                       temp=num(here.temperature_2m_mean.item()), townTemp=num(base.temperature_2m_mean.item()))
            if air is not None and h >= 6:
                row["solar"] = num(here[SOLAR].item() / 3600)  # 1-hour J/m² to W/m²
                row["dew"] = num(here.dewpoint_temperature_2m_mean.item())
                column = profile(upper, launch, h)
                row["profile"] = wind_column(column)
                if DIRECT in here:
                    row["direct"] = num(here[DIRECT].item()/3600)
                if "specific_humidity" in column:
                    row["humidity"] = [[int(p),num(q)] for p,q in zip(column.level.values,column.specific_humidity.values)]
                if low:
                    row["low"] = wind_column(profile(upper, low, h))
            rows.append(row)
        if not any(r["speed"] is not None and r["temp"] is not None for r in rows):
            raise ValueError(f"No usable surface forecast for {site}")
        if air is not None and not any(sum(all(x is not None for x in level)
                for level in r.get("profile", [])) >= 2 for r in rows):
            raise ValueError(f"No usable pressure profiles for {site}")
        sites[site] = rows
    return dict(format="ridgecast-wn3-v1", init=start.isoformat().replace("+00:00", "Z"),
                mode="profiles" if air is not None else "surface", sites=sites)


def export(path, billing_project=""):
    from obstore.auth.google import GoogleCredentialProvider
    if billing_project and not re.fullmatch(r"[a-z][a-z0-9-]{4,28}[a-z0-9]", billing_project):
        raise ValueError("Use a Cloud project ID, not a project name or credential")
    provider = GoogleCredentialProvider()
    surface = open_group(provider)
    air = open_group(provider, billing_project) if billing_project else None
    result = extract(surface, air)
    Path(path).write_text(json.dumps(result, allow_nan=False, separators=(",", ":")))
    print("WeatherNext 3", result["mode"], result["init"], "saved to", path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--billing-project", default="", help="Opt in to paid pressure-level reads with this project")
    parser.add_argument("--out", default="ridgecast-wn3.json")
    args = parser.parse_args()
    export(args.out, args.billing_project)
