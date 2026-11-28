import json
import hashlib
from pathlib import Path
from urllib.request import Request, urlopen
from datetime import datetime, timezone

URL = "https://weathermarket.io/api/index"

def main():
    request = Request(URL, headers={"Accept": "application/json", "User-Agent": "FlareMarket-testnet/0.1"})
    with urlopen(request, timeout=30) as response:
        raw = response.read(2_000_001)
    if len(raw) > 2_000_000:
        raise ValueError("Response too large")
    data = json.loads(raw)
    if not isinstance(data, (dict, list)) or not data:
        raise ValueError("Unexpected response")
    if isinstance(data, dict) and data.get("error"):
        raise ValueError("Provider returned an error")
    dest = Path("data/kweather-probe")
    dest.mkdir(parents=True, exist_ok=True)
    (dest / "response.json").write_bytes(raw)
    (dest / "metadata.json").write_text(json.dumps({
        "url": URL, "retrieved_at": datetime.now(timezone.utc).isoformat(),
        "response_sha256": hashlib.sha256(raw).hexdigest(),
        "attribution": "Powered by Weather Data Market",
        "attribution_url": "https://weathermarket.io/",
        "settlement_eligible": False, "verified_on_chain": False,
        "status": "DISPLAY_ONLY"
    }, indent=2))
    print("Response shape:", list(data) if isinstance(data, dict) else "list")
    print("Public response saved; not settlement evidence.")

if __name__ == "__main__":
    main()
