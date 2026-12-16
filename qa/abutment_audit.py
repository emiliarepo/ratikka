"""Audit packed bridge and secondary crossing abutments against adjoining city tiles.

Catches abrupt vertical steps, dry-to-water drops, and unharmonized cycleway/road
material jumps where structures meet the base terrain raster.
"""
from __future__ import annotations

import argparse
import base64
import gzip
import json
import math
from pathlib import Path
import struct
import sys

TILE_SIZE = 192
MAX_STEP_M = 0.35
WATER_Y = 0.25
SOFT_SURFACES = frozenset({0, 1, 2, 3})  # GROUND, GRASS, WOOD, SHRUB


def _load_rc(path: Path) -> dict:
    return json.loads(gzip.decompress(path.read_bytes()))


def _decode_i16(b64: str) -> tuple[int, ...]:
    raw = base64.b64decode(b64)
    return struct.unpack(f"<{len(raw) // 2}h", raw)


def _decode_u8(b64: str) -> bytes:
    return base64.b64decode(b64)


class TileSampler:
    def __init__(self, city_dir: Path):
        self.city_dir = city_dir
        self._cache: dict[str, dict | None] = {}

    def _tile(self, key: str) -> dict | None:
        if key not in self._cache:
            p = self.city_dir / "tiles" / f"{key}.rc"
            if not p.exists():
                self._cache[key] = None
            else:
                raw = _load_rc(p)
                factor = int(raw.get("factor", 1))
                dim = int(raw.get("dim", TILE_SIZE * factor + 2))
                tx = raw["x"] if "x" in raw else raw["i"] * TILE_SIZE
                tz = raw["z"] if "z" in raw else raw["k"] * TILE_SIZE
                self._cache[key] = {
                    "x": tx,
                    "z": tz,
                    "factor": factor,
                    "dim": dim,
                    "h": _decode_i16(raw["h"]),
                    "ground": _decode_u8(raw["ground"]),
                }
        return self._cache[key]

    def sample(self, x: float, z: float) -> tuple[float, int] | None:
        i = math.floor(x / TILE_SIZE)
        k = math.floor(z / TILE_SIZE)
        t = self._tile(f"{i}_{k}")
        if t is None:
            return None
        lx = x - t["x"]
        lz = z - t["z"]
        ix = max(0, min(192, int(round(lx))))
        iz = max(0, min(192, int(round(lz))))
        y = t["h"][ix + iz * 193] * 0.01
        factor = t["factor"]
        dim = t["dim"]
        pad = 1 if dim == TILE_SIZE * factor + 2 else 0
        gx = max(0, min(dim - 1, int(math.floor(lx * factor)) + pad))
        gz = max(0, min(dim - 1, int(math.floor(lz * factor)) + pad))
        sid = t["ground"][gx + gz * dim]
        return y, sid


def audit(city_dir: Path | str) -> dict:
    city = Path(city_dir)
    paths = _load_rc(city / "paths.rc")
    sampler = TileSampler(city)
    checked = 0
    step_findings: list[dict] = []
    water_findings: list[dict] = []
    material_findings: list[dict] = []

    # 1. Primary tram bridges (`paths["bridges"]`)
    for b in paths.get("bridges", []):
        pts = b.get("points") or []
        if len(pts) < 2:
            continue
        name = b.get("name") or b.get("way") or "bridge"
        for end_name, pt, sign in (("start", pts[0], -1.0), ("end", pts[-1], 1.0)):
            x, y, z, tx, tz = pt[:5]
            checked += 1
            # Probe 1.5 m beyond the abutment along the bridge tangent.
            px, pz = x + tx * 1.5 * sign, z + tz * 1.5 * sign
            s = sampler.sample(px, pz)
            if s is None:
                continue
            gy, sid = s
            if gy < WATER_Y or sid == 255:
                water_findings.append({"bridge": name, "end": end_name, "x": round(px, 1), "z": round(pz, 1), "groundY": round(gy, 2), "surface": sid})
            else:
                if abs(y - gy) > MAX_STEP_M:
                    step_findings.append({"bridge": name, "end": end_name, "x": round(px, 1), "z": round(pz, 1), "deckY": round(y, 2), "groundY": round(gy, 2), "deltaM": round(y - gy, 3)})
                if sid in SOFT_SURFACES:
                    material_findings.append({"bridge": name, "end": end_name, "x": round(px, 1), "z": round(pz, 1), "surface": sid})

    # 2. Secondary crossings (`paths["crossings"]`)
    for c in paths.get("crossings", []):
        axis = c.get("axis")
        if not axis or len(axis) < 7:
            continue
        x0, z0, u, v, length, ya, yb = axis[:7]
        name = c.get("name") or c.get("way") or "crossing"
        for end_name, ex, ey, ez, sign in (
            ("start", x0, ya, z0, -1.0),
            ("end", x0 + u * length, yb, z0 + v * length, 1.0),
        ):
            checked += 1
            px, pz = ex + u * 1.5 * sign, ez + v * 1.5 * sign
            s = sampler.sample(px, pz)
            if s is None:
                continue
            gy, sid = s
            if gy < WATER_Y or sid == 255:
                water_findings.append({"bridge": name, "end": end_name, "x": round(px, 1), "z": round(pz, 1), "groundY": round(gy, 2), "surface": sid})
            else:
                if abs(ey - gy) > MAX_STEP_M:
                    step_findings.append({"bridge": name, "end": end_name, "x": round(px, 1), "z": round(pz, 1), "deckY": round(ey, 2), "groundY": round(gy, 2), "deltaM": round(ey - gy, 3)})
                if sid in SOFT_SURFACES:
                    material_findings.append({"bridge": name, "end": end_name, "x": round(px, 1), "z": round(pz, 1), "surface": sid})

    step_findings.sort(key=lambda r: -abs(r["deltaM"]))
    return {
        "checkedEnds": checked,
        "stepCount": len(step_findings),
        "waterCount": len(water_findings),
        "softLandingCount": len(material_findings),
        "worstSteps": step_findings[:10],
        "waterEnds": water_findings[:10],
        "softLandings": material_findings[:10],
    }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("city", nargs="?", default="web/city")
    ap.add_argument("--strict", action="store_true")
    args = ap.parse_args()
    report = audit(args.city)
    print(json.dumps(report, indent=2, ensure_ascii=False))
    if args.strict and (report["stepCount"] > 0 or report["waterCount"] > 0):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
