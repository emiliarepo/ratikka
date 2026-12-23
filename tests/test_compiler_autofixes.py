"""Unit tests for compiler autofixes and orphan-speck detection."""
from __future__ import annotations

from base64 import b64encode
import numpy as np

from compiler.geo import T
from compiler.layout import CURB, CYCLE, GRASS, PAVE, ROAD, WOOD
from compiler.space import KERB_DASH, heal_kerb_dashes, heal_orphan_specks, heal_slivers, sanitize_props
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


def test_slanting_kerb_keeps_cells_that_lie_apart() -> None:
    g = np.full((20, 20), ROAD, dtype=np.uint8)
    line = [(2, 2), (3, 3), (3, 4), (5, 6), (7, 9), (9, 12)]
    for r, c in line:
        g[:r+1, c:] = PAVE
    for r, c in line:
        g[r, c] = CURB
    g[16, 4] = CURB
    # A cycle path has no edge code of its own.
    g[16, 10] = g[17, 11] = CYCLE
    healed = heal_orphan_specks(g)
    assert all(healed[r, c] == CURB for r, c in line)
    assert healed[16, 4] == healed[16, 10] == healed[17, 11] == ROAD
    assert (healed != g).sum() == 3


def test_kerb_through_one_material_leaves_no_dots() -> None:
    g = np.full((20, 20), GRASS, dtype=np.uint8)
    for r in range(2, 18, 3):
        g[r, r//2+3] = CURB
    assert (heal_orphan_specks(g) == GRASS).all()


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


def test_sanitize_props_drops_water_and_steep_cliff_and_resnaps_y() -> None:
    def height_fn(x: float, z: float) -> float:
        if x < 10:
            return 0.1  # water
        if x >= 50:
            return 2.0 + (x - 50) * 0.9  # 0.9 slope cliff
        return 3.45  # flat dry ground

    props = {
        (0, 0): [
            ['light', 5.0, 2.0, 10.0, 0.0, 1.0, 'wet-light'],
            ['seat', 60.0, 11.0, 10.0, 0.0, 1.0, 'cliff-seat'],
            ['bin', 25.0, 9.99, 10.0, 0.0, 1.0, 'floating-bin'],
            ['zebra', 5.0, 0.1, 10.0, 0.0, 4.0, 'keep-zebra'],
        ]
    }
    removed = sanitize_props(props, height_fn)
    assert removed == 2
    ids = [p[6] for p in props[(0, 0)]]
    assert ids == ['floating-bin', 'keep-zebra']
    assert props[(0, 0)][0][2] == 3.45


def test_a_kerb_in_a_lawn_leaves_no_dashes_but_a_kerb_that_borders_something_stays() -> None:
    lawn = np.full((60, 60), GRASS)
    for n in range(8):
        lawn[20+n, 5+6*n:9+6*n] = CURB  # A sloping line with gaps, as a thin kerb is painted
    assert (heal_kerb_dashes(lawn) == GRASS).all()

    street = lawn.copy()
    for n in range(8):
        street[21+n:, 5+6*n:11+6*n] = ROAD
    assert (heal_kerb_dashes(street) == street).all(), 'the kerb between lawn and road keeps its cells'

    solid = np.full((60, 60), GRASS)
    solid[30, 2:-2] = CURB
    assert (heal_kerb_dashes(solid) == solid).all(), 'an unbroken kerb is a kerb'


def test_a_kerb_dash_that_reaches_the_margin_waits_for_the_next_tile() -> None:
    g = np.full((60, 60), WOOD)
    g[10, :4] = g[40, 20:24] = CURB
    out = heal_kerb_dashes(g)
    assert (out[10, :4] == CURB).all() and (out[40] == WOOD).all()
    assert KERB_DASH < 20, 'the margin of a tile holds a whole dash'
