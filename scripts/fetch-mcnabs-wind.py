import datetime as dt
import hashlib
import json
import math
import sys
import urllib.parse
import urllib.request
from pathlib import Path

def classify(value, flag):
    if flag not in (None, "") or type(value) not in (int, float) or not math.isfinite(value) or value < 0:
        return "REVIEW"
    return "YES" if value > 50 else "NO"

def main():
    day = dt.date.fromisoformat(sys.argv[1])
    # Allow only closed standard-time days (AST, UTC-4).
    ast = dt.timezone(dt.timedelta(hours=-4))
    if day >= dt.datetime.now(ast).date():
        raise SystemExit("Day not closed")
    query = urllib.parse.urlencode({"filter": f"CLIMATE_IDENTIFIER = '8203478' AND LOCAL_YEAR = {day.year} AND LOCAL_MONTH = {day.month} AND LOCAL_DAY = {day.day}", "f": "json", "limit": 10})
    url = "https://api.weather.gc.ca/collections/climate-daily/items?" + query
    with urllib.request.urlopen(url, timeout=30) as response:
        raw = response.read()
    features = json.loads(raw)["features"]
    matches = [f["properties"] for f in features if str(f["properties"].get("CLIMATE_IDENTIFIER")) == "8203478" and str(f["properties"].get("LOCAL_DATE", ""))[:10] == str(day)]
    print("API feature count:", len(features), "matching records:", len(matches))
    if features:
        print("First record:", json.dumps(features[0]["properties"], sort_keys=True))
    p = matches[0] if len(matches) == 1 else {}
    result = {"date": str(day), "station": "8203478", "source": url, "retrieved_at": dt.datetime.now(dt.timezone.utc).isoformat(), "gust_kmh": p.get("SPEED_MAX_GUST"), "flag": p.get("SPEED_MAX_GUST_FLAG"), "candidate": classify(p.get("SPEED_MAX_GUST"), p.get("SPEED_MAX_GUST_FLAG")), "sha256": hashlib.sha256(raw).hexdigest(), "verified_on_chain": False}
    out = Path("data/weather-evidence") / str(day)
    out.mkdir(parents=True, exist_ok=True)
    (out / "source.json").write_bytes(raw)
    (out / "result.json").write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result, indent=2))

if __name__ == "__main__":
    main()
