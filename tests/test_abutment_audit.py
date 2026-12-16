"""Synthetic unit tests for qa/abutment_audit.py."""
from __future__ import annotations

import base64
import gzip
import json
from pathlib import Path
import struct

from qa.abutment_audit import audit


def _write_rc(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(gzip.compress(json.dumps(data).encode("utf-8")))


def _make_tile(x: int, z: int, height_cm: int, surface_id: int) -> dict:
    h = struct.pack(f"<{193 * 193}h", *([height_cm] * (193 * 193)))
    g = bytes([surface_id] * (192 * 192))
    return {
        "x": x,
        "z": z,
        "factor": 1,
        "dim": 192,
        "h": base64.b64encode(h).decode("ascii"),
        "ground": base64.b64encode(g).decode("ascii"),
    }


def test_abutment_audit_passes_flush_bridge_and_flags_step_and_water(tmp_path: Path) -> None:
    _write_rc(tmp_path / "tiles" / "0_0.rc", _make_tile(0, 0, 300, 7))
    _write_rc(tmp_path / "tiles" / "1_0.rc", _make_tile(192, 0, 0, 255))
    paths = {
        "bridges": [
            {
                "name": "Flush Bridge",
                "points": [[20.0, 3.05, 50.0, 1.0, 0.0], [60.0, 2.95, 50.0, 1.0, 0.0]],
            },
            {
                "name": "Stepped Bridge",
                "points": [[20.0, 3.80, 90.0, 1.0, 0.0], [60.0, 3.00, 90.0, 1.0, 0.0]],
            },
        ],
        "crossings": [
            {
                "name": "Water Drop Crossing",
                "axis": [180.0, 50.0, 1.0, 0.0, 20.0, 3.0, 3.0, 0.0],
            }
        ],
    }
    _write_rc(tmp_path / "paths.rc", paths)
    report = audit(tmp_path)
    assert report["checkedEnds"] == 6
    assert report["stepCount"] == 1
    assert report["worstSteps"][0]["bridge"] == "Stepped Bridge"
    assert report["waterCount"] == 1
    assert report["waterEnds"][0]["bridge"] == "Water Drop Crossing"
