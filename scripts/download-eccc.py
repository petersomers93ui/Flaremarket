#!/usr/bin/env python3
"""Download official ECCC hourly CSVs for an explicitly selected station.
No inferred station IDs; failed or incomplete downloads are not treated as observations.
"""
import argparse, pathlib, urllib.request, urllib.parse, csv, io, time
p=argparse.ArgumentParser()
p.add_argument('--station', required=True, type=int)
p.add_argument('--start', type=int, default=2016)
p.add_argument('--end', type=int, default=2025)
p.add_argument('--out', default='weather-data')
a=p.parse_args()
out=pathlib.Path(a.out)/str(a.station)
out.mkdir(parents=True,exist_ok=True)
fail=[]
for year in range(a.start,a.end+1):
    for month in range(1,13):
        q=urllib.parse.urlencode(dict(format='csv',stationID=a.station,Year=year,Month=month,Day=1,timeframe=1,submit='Download Data'))
        url='https://climate.weather.gc.ca/climate_data/bulk_data_e.html?'+q
        dest=out/f'{year}-{month:02}.csv'
        try:
            with urllib.request.urlopen(url,timeout=60) as r:
                data=r.read()
            rows=csv.DictReader(io.StringIO(data.decode('utf-8-sig')))
            if not rows.fieldnames or not any('Date/Time' in k for k in rows.fieldnames) or not next(rows,None):
                raise ValueError('No recognizable hourly observations')
            dest.write_bytes(data)
            print(dest,flush=True)
        except Exception as e:
            fail.append((year,month,str(e)))
        time.sleep(0.5)
if fail:
    print('Failed months:',fail)
    raise SystemExit(1)
