"""Cache Helsinki orthophotos along both line 12 directions."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from hashlib import sha256
from io import BytesIO
import json
from math import floor
from pathlib import Path
import time

from PIL import Image
import requests
from shapely.geometry import LineString, box

ROOT = Path(__file__).resolve().parents[2] / ".local/sources"
CACHE = ROOT / "aerial"
ROUTES = ROOT / "rails/routes.json"
WMS = "https://kartta.hel.fi/ws/geoserver/avoindata/wms"
LAYER = "avoindata:Ortoilmakuva_2026_5cm"
E, N, SIDE, PX, PAD = 25497000, 6673000, 192, 1024, 130
KEYS = ("12-0", "12-1")
CREDIT = "© Helsingin kaupunki, kaupunkimittauspalvelut"


def bounds(i, k):
    west, north = E + i * SIDE, N - k * SIDE
    return west, north - SIDE, west + SIDE, north


def cells(routes):
    result = set()
    for key in KEYS:
        line = LineString(routes[key]["points"])
        w, s, e, n = line.bounds
        for i in range(floor((w-E-PAD)/SIDE)-1, floor((e-E+PAD)/SIDE)+1):
            for k in range(floor((N-n-PAD)/SIDE)-1, floor((N-s+PAD)/SIDE)+1):
                if line.distance(box(*bounds(i, k))) <= PAD:
                    result.add((i, k))
    return sorted(result)


def validate(data):
    with Image.open(BytesIO(data)) as im:
        if (im.format, im.mode, im.size) != ("JPEG", "RGB", (PX, PX)):
            raise ValueError(f"Unexpected {im.format} {im.mode} {im.size}")
        if all(lo == hi for lo, hi in im.getextrema()):
            raise ValueError("Solid fill, possible missing data")
    return sha256(data).hexdigest()


def fetch(record, previous, offline):
    path = CACHE / record["file"]
    if path.exists() and previous.get("bbox") == record["bbox"]:
        data = path.read_bytes()
        if sha256(data).hexdigest() == previous.get("sha256"):
            validate(data)
            return previous
    if offline:
        return dict(record, error="Missing or unmatched tile")
    params = dict(service="WMS", request="GetMap", version="1.1.1", layers=LAYER,
                  styles="", srs="EPSG:3879", bbox=",".join(map(str, record["bbox"])),
                  width=PX, height=PX, format="image/jpeg")
    for delay in (1, 5, 20):
        time.sleep(delay)
        try:
            r = requests.get(WMS, params=params, timeout=(10, 45),
                             headers={"User-Agent": "RATIKKA/line12 local map inspection"})
            r.raise_for_status()
            digest = validate(r.content)
            temp = path.with_suffix(".part")
            temp.write_bytes(r.content)
            temp.replace(path)
            record.pop("error", None)
            return dict(record, sha256=digest, bytes=len(r.content), url=r.url,
                        fetched=datetime.now(timezone.utc).isoformat())
        except (requests.RequestException, OSError, ValueError) as exc:
            record["error"] = str(exc)
            print(path.name, exc, flush=True)
            if isinstance(exc, requests.HTTPError) and exc.response.status_code == 429:
                retry = exc.response.headers.get("Retry-After", "")
                time.sleep(max(60, int(retry) if retry.isdigit() else 60))
    return record


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify locally without downloading")
    args = parser.parse_args()
    raw = ROUTES.read_bytes()
    source = json.loads(raw)
    if source["crs"] != "EPSG:3879":
        raise ValueError(source["crs"])
    (CACHE / "tiles").mkdir(parents=True, exist_ok=True)
    path = CACHE / "manifest.json"
    old = json.loads(path.read_text()) if path.exists() else {}
    previous = {t["file"]: t for t in old.get("tiles", [])} if old.get("layer") == LAYER else {}
    tiles = [dict(file=f"tiles/{i}_{k}.jpg", bbox=list(bounds(i, k)))
             for i, k in cells(source["routes"])]
    for index, tile in enumerate(tiles):
        saved = previous.get(tile["file"])
        if saved and saved.get("bbox") == tile["bbox"] and "sha256" in saved:
            tiles[index] = saved
    manifest = dict(capture=["2026-04-14", "2026-04-17"], layer=LAYER, credit=CREDIT, catalogue="https://kartta.hel.fi/paikkatietohakemisto/pth/?id=690&l=fi",
                    crs=source["crs"], routes_sha256=sha256(raw).hexdigest(), directions=KEYS,
                    buffer_m=PAD, side_m=SIDE, pixels=PX, tiles=tiles)
    print(len(tiles), "requested", flush=True)
    with ThreadPoolExecutor(max_workers=2) as pool:
        jobs = [pool.submit(fetch, dict(file=t["file"], bbox=t["bbox"]), previous.get(t["file"], {}), args.check) for t in tiles]
        for j, job in enumerate(jobs):
            tiles[j] = job.result()
            if not args.check:
                tmp = path.with_suffix(".tmp")
                tmp.write_text(json.dumps(manifest, indent=2, ensure_ascii=False))
                tmp.replace(path)
    errors = [t["file"] for t in tiles if "error" in t]
    if args.check and old.get("routes_sha256") != manifest["routes_sha256"]:
        raise SystemExit("Route input changed. Re-run acquisition to update the manifest.")
    print("Gaps:", errors)
    raise SystemExit(bool(errors))


if __name__ == "__main__":
    main()
