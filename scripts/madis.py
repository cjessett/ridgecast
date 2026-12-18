"""Read public MADIS records and preserve a single observation time per station."""
import concurrent.futures
import datetime as dt
import json
import math
import sys
import urllib.request
import xml.etree.ElementTree as ET

UTC = dt.timezone.utc
ENDPOINT = 'https://madis-data.ncep.noaa.gov/madisPublic/cgi-bin/madisXmlPublicDir'
QUERY = '?time=0&minbck=-59&minfwd=0&recwin=3&timefilter=0&dfltrsel=3&stasel=1&stanam={}&pvdrsel=0&varsel=2&qctype=0&qcsel=1&xml=1&csvmiss=0'


def parse(xml, station, now):
    groups = {}
    for record in ET.fromstring(xml).iter('record'):
        attr = record.attrib
        if attr.get('shef_id') != station or attr.get('QCD') in ('X', 'Q', 'B'):
            continue
        try:
            time = dt.datetime.fromisoformat(attr['ObTime'].rstrip('Z')).replace(tzinfo=UTC)
            value = float(attr['data_value'])
        except (KeyError, ValueError):
            continue
        if math.isfinite(value) and -600 <= (now - time).total_seconds() <= 10800:
            groups.setdefault(time, {})[attr['var']] = value
    for time in sorted(groups, reverse=True):
        values = groups[time]
        speed = values.get('V-FF', -1)
        direction = values.get('V-DD', -1)
        temp = values.get('V-T', -1)
        gust = values.get('V-FFGUST', -1)
        if not 0 <= speed <= 150 or (speed > 0 and not 0 <= direction <= 360):
            continue
        return dict(id=station, source='NOAA MADIS', at=time.isoformat(),
                    speed=speed*2.236936, deg=direction if 0 <= direction <= 360 else None,
                    temp=(temp-273.15)*1.8+32 if 180 < temp < 340 else None,
                    gust=gust*2.236936 if 0 <= gust <= 150 else None)


def request(station):
    try:
        query = QUERY.replace('minbck=-59', 'minbck=-120') if station in ('MTIC1', 'MPWC1') else QUERY
        with urllib.request.urlopen(ENDPOINT+query.format(station), timeout=40) as response:
            return parse(response.read(1000000), station, dt.datetime.now(UTC))
    except Exception as error:
        print(station, str(error), file=sys.stderr)


if __name__ == '__main__':
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        print(json.dumps(list(filter(None, pool.map(request, sys.argv[1:])))))
