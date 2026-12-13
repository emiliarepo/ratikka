"""Summarise same-camera frame intervals without including stage setup."""
import json
import os
from math import ceil
from pathlib import Path
import sys

ROOT = Path(os.environ.get("RATIKKA_FIXTURES", Path(__file__).resolve().parents[2] / ".local/compare"))


def quantiles(values):
    values = sorted(x for x in values if x is not None and x > 0)
    if not values:
        return "unavailable"
    return " ".join(f"{values[ceil(p*len(values)/100)-1]:.2f}" for p in (50, 95, 99))


print("view run frames first_ms | frame_ms p50 p95 p99 max >33 >50 | GPU_ms p50 p95 p99 count")
for name in sys.argv[1:] or ("zoo", "rain", "sunset", "side"):
    folder = ROOT / name
    fixture = json.loads((folder / "scene.json").read_text())
    for run in ("web", "cold", "warm"):
        path = folder / f"{run}.json"
        if not path.exists():
            continue
        data = json.loads(path.read_text())
        if data.get("paths_sha256") != fixture["paths_sha256"] and "paths_sha256" in data:
            raise ValueError(f"{path} belongs to another city bake")
        if run != "web":
            assert data["driver"] in {"metal","vulkan","d3d12"} and data["renderer"] == "forward_plus"
            assert data["size"] == "(1440, 900)"
        first = data["samples"][0][0]
        intervals, gpu, *_ = zip(*data["samples"][60:])
        print(name, run, len(intervals), round(first, 2), "|", quantiles(intervals),
              round(max(intervals), 2), sum(t > 33 for t in intervals), sum(t > 50 for t in intervals),
              "|", quantiles(gpu), sum(bool(t) for t in gpu))
