"""Verify the frozen benchmark before quoting timings from different renderers."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import struct
import statistics

VIEWS = ("sunset", "rain", "side", "zoo")


def measure(samples, count):
    if len(samples) != count + 60:
        raise ValueError(f"Expected {count} measured frames and 60 for warm-up")
    rows = samples[60:]
    times = [r[0] for r in rows]
    if any(v <= 0 or not math.isfinite(v) for v in times):
        raise ValueError("Non-positive or invalid frame interval")
    gpu = [r[1] for r in rows if r[1] is not None and r[1] > 0]
    def quantile(a, p):
        return round(sorted(a)[math.ceil(p * len(a)) - 1], 3) if a else None
    return dict(fps=round(1000/statistics.mean(times)), frames=len(times), samples=len(gpu),
                median=quantile(times, .5), p95=quantile(times, .95), p99=quantile(times, .99),
                worst=quantile(times, 1), gpu95=quantile(gpu, .95),
                over33=sum(v > 33 for v in times), over50=sum(v > 50 for v in times))


def verify_pose(scene, native):
    for name in ("sun", "eye", "forward"):
        if len(scene[name]) != 3 or math.dist(scene[name], native[name]) > .00001:
            raise ValueError(f"Different {name} in the native run")
    if scene["fov"] != native["fov"] or native["size"] != [1440, 900] or native["warmup"] != 60:
        raise ValueError("Different lens, resolution or warm-up")
    if native["measurement"] != "offscreen_gpu_wait":
        raise ValueError("Wrong Rust benchmark mode")


def comparison(root, rust, frames):
    output = {"views": {}}
    for view in VIEWS:
        base = root / view
        scene = json.loads((base / "scene.json").read_text())
        paths = output.setdefault("paths", scene["paths_sha256"])
        checks = {}
        if scene["paths_sha256"] != paths or scene["quality"] != 2:
            raise ValueError(f"{view} uses different paths or quality")
        for label, item, capture in [
            ("Three.js", base / "web.json", base / "web.png"),
            ("Godot", base / "warm.json", base / "metal.png"),
            ("Rust", rust / f"{view}.json", rust / f"{view}.png"),
        ]:
            run = json.loads(item.read_text())
            if run["paths_sha256"] != paths or run.get("view", view) != view:
                raise ValueError(f"{item} uses the wrong paths or view")
            if run.get("fixture_sha256") != scene.get("fixture_sha256"):
                raise ValueError(f"{item} uses a stale geometry export")
            if label == "Godot" and (run["renderer"] != "forward_plus" or run["pass"] != "warm"):
                raise ValueError("Use the warm Forward+ run")
            if label == "Rust":
                verify_pose(scene, run)
            with capture.open("rb") as f:
                header = f.read(24)
            if not header.startswith(b"\x89PNG\r\n\x1a\n") or struct.unpack(">II", header[16:]) != (1440, 900):
                raise ValueError(f"Invalid frame capture {capture}")
            checks[label] = measure(run["samples"], frames)
            checks[label]["capture"] = str(capture)
            checks[label]["sha256"] = hashlib.sha256(capture.read_bytes()).hexdigest()
        output["views"][view] = checks
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(".local/compare"))
    parser.add_argument("--rust", type=Path, default=Path(".local/matched"))
    parser.add_argument("--frames", type=int, default=360)
    args = parser.parse_args()
    result = comparison(args.root, args.rust, args.frames)
    (args.root/"report.json").write_text(json.dumps(result, indent=2)+"\n")
    print("Scene | Renderer | FPS | Median | p95 | p99 | Worst | GPU p95 | Timed GPU samples")
    print("---|---|---:|---:|---:|---:|---:|---:|---:")
    for scene, group in result["views"].items():
        for label, row in group.items():
            print(f"{scene} | {label} |", " | ".join(str(row[k]) for k in
                ("fps", "median", "p95", "p99", "worst", "gpu95", "samples")) )
