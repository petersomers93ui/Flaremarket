import csv
import importlib.util
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("wind", ROOT / "scripts/fetch-mcnabs-wind.py")
wind = importlib.util.module_from_spec(spec)
spec.loader.exec_module(wind)

class WindTests(unittest.TestCase):
    def test_threshold(self):
        for value, expected in [(49, "NO"), (50, "NO"), (51, "YES"), (70, "YES"), (None, "REVIEW"), (-1, "REVIEW"), (float("nan"), "REVIEW"), (True, "REVIEW")]:
            self.assertEqual(wind.classify(value, None), expected)
        self.assertEqual(wind.classify(70, "M"), "REVIEW")

    def test_historical_sample(self):
        counts = dict(YES=0, NO=0, REVIEW=0)
        with (ROOT / "data/mcnabs-wind-sample-2026-11.csv").open() as f:
            rows = list(csv.DictReader(f))
        self.assertEqual(len(rows), 27)
        self.assertEqual(len({r["date"] for r in rows}), 27)
        for row in rows:
            self.assertEqual(row["climate_id"], "8203478")
            value = float(row["max_gust_kmh"]) if row["max_gust_kmh"] else None
            counts[wind.classify(value, None)] += 1
        self.assertEqual(counts, dict(YES=4, NO=18, REVIEW=5))

if __name__ == "__main__":
    unittest.main()
