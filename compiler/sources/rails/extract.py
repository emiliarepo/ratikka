"""Extract OSM track centrelines with node identity intact."""
import hashlib
import json
from pathlib import Path

import osmium
from pyproj import Transformer

ROOT = Path(__file__).resolve().parents[3] / ".local/sources"
PBF = ROOT / "osm/Helsinki.osm.pbf"
LINES = ROOT / "hsl/lines.json"
OUT = ROOT / "rails"


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def write(name, data):
    OUT.mkdir(exist_ok=True, parents=True)
    (OUT / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False))


def extract():
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    ways = []
    for w in osmium.FileProcessor(str(PBF)).with_locations().with_filter(
        osmium.filter.EntityFilter(osmium.osm.WAY)
    ):
        if w.tags.get("railway") not in ("tram", "light_rail") and not (w.tags.get("railway") == "construction" and w.tags.get("construction") in ("tram", "light_rail")):
            continue
        nodes = [n.ref for n in w.nodes]
        xy = [tuple(round(c, 3) for c in project.transform(n.lon, n.lat)) for n in w.nodes]
        ways.append(dict(id=w.id, nodes=nodes, tags=dict(w.tags), xy=xy))
    write("network.json", dict(sha256=digest(PBF), ways=ways))
    write("tracks.geojson", dict(type="FeatureCollection", features=[
        dict(type="Feature", properties={**w["tags"], "id": w["id"]},
             geometry=dict(type="LineString", coordinates=w["xy"])) for w in ways
    ]))


if __name__ == "__main__":
    extract()
