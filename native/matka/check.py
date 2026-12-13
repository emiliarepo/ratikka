"""Integration checks from repository root. All outputs stay in .local/matka."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys

OUT = Path(".local/matka")
EXE = Path(sys.argv[1]) if len(sys.argv)>1 else OUT / "target/release/ratikka-matka"


def run(label, *args):
    subprocess.run([EXE, "--out", label, *map(str, args)], check=True,
                   stdout=subprocess.DEVNULL)
    result = json.loads((OUT / (label + ".json")).read_text())
    rows = result["samples"]
    assert len(rows) == result["frame_ms"]["n"] == len(result["gpu_samples"])
    assert len(result["events"]) == result["loads"]
    assert result["unique"] == len({tuple(e["cell"]) for e in result["events"]})
    assert result["size"] == [1440, 900]
    assert all(r[6] > 0 for r in rows)
    digest = hashlib.sha256((OUT / (label + ".png")).read_bytes()).hexdigest()
    print(label, round(result["fps"], 1), result["unique"], digest, flush=True)
    return rows, digest


def verify(direction, start, stops):
    key = f"12-{direction}"
    route = json.loads((OUT / "data" / key / "scene.json").read_text())
    opened = {s[0] for s in route["samples"] if s[2] > 0.5}
    assert len(route["stops"]) == stops and set(route["stops"]) <= opened
    assert {m["part"] for m in route["meshes"]} == set(range(5))
    assert sum(m["bellows"] for m in route["meshes"]) == 4
    args = ["--route", key, "--metres", start, "--cache", "sync"]
    high, a = run(key + "-60", *args, "--step", 1/60, "--frames", 721)
    low, b = run(key + "-20", *args, "--step", 1/20, "--frames", 241)
    assert a == b
    assert all(h[1:3] == l[1:3] for h, l in zip(high[::3], low, strict=True))
    assert high[-1][1] > high[0][1]
    warm, c = run(key + "-warm", "--route", key, "--metres", start, "--cache",
                  "warm", "--step", 1/20, "--frames", 241)
    assert b == c
    assert not any(row[3] or row[4] for row in warm)
    assert any(row[3] for row in low)


if __name__ == "__main__":
    verify(0, 190, 13)
    verify(1, 6800, 12)
