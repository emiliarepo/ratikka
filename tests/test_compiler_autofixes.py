"""Unit tests for compiler autofixes and orphan-speck detection."""
from __future__ import annotations

from base64 import b64encode
import numpy as np

from compiler.geo import T
from compiler.layout import CURB, CYCLE, GRASS, PAVE, ROAD
from compiler.space import heal_orphan_specks, heal_slivers
from qa.surface_sanity import orphan_speck_findings


def test_heal_orphan_specks_dissolves_isolated_curb_and_cycle_but_keeps_strips() -> None:
    g = np.full((10, 10), ROAD, dtype=np.uint8)
    # Isolated 1-texel CURB and CYCLE specks surrounded by ROAD.
    g[2, 2] = CURB
    g[2, 7] = CYCLE
    # Continuous 3-texel CURB strip and 2-texel CYCLE strip must be preserved.
    g[6, 2:5] = CURB
    g[8, 6:8] = CYCLE

    healed = heal_orphan_specks(g)
    assert healed[2, 2] == ROAD
    assert healed[2, 7] == ROAD
    assert (healed[6, 2:5] == CURB).all()
    assert (healed[8, 6:8] == CYCLE).all()


def test_heal_slivers_and_orphan_specks_compose_cleanly() -> None:
    g = np.full((8, 8), PAVE, dtype=np.uint8)
    g[3, 1:7] = GRASS  # 1-texel grass seam trapped between PAVE
    g[5, 4] = CURB     # 1-texel orphan curb dot
    out = heal_orphan_specks(heal_slivers(g))
    assert (out[3, 1:7] == PAVE).all()
    assert out[5, 4] == PAVE


def test_orphan_speck_findings_detects_isolated_curb_on_packed_tile() -> None:
    dim = T + 2
    g = np.full((dim, dim), ROAD, dtype=np.uint8)
    g[15, 20] = CURB
    g[30, 40:44] = CURB  # continuous strip -> not an orphan
    tile = {
        'i': 0, 'k': 0, 'factor': 1,
        'ground': b64encode(g.tobytes()).decode('ascii'),
    }
    found = orphan_speck_findings(tile)
    assert len(found) == 1
    assert found[0]['material'] == CURB
