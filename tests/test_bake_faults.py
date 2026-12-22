import numpy as np

from compiler.layout import CURB, GRASS, PAVE, ROAD, ROCK, SOIL, TRAM
from qa.bake_faults import leaning, steep, surfaces, teeth

F = 3


def ground(fill, *patches):
    ids = np.full((30*F+2, 30*F+2), fill, 'u1')
    for x0, z0, x1, z1, material in patches:
        ids[1+z0:1+z1, 1+x0:1+x1] = material
    return ids


def rules(ids, trees=()):
    return sorted(row[0] for row in surfaces(ids, F, trees))


def test_a_scrap_of_paving_in_a_lawn_counts_but_a_path_does_not():
    assert rules(ground(GRASS, (30, 30, 33, 32, PAVE))) == ['lawn scraps']
    assert rules(ground(GRASS, (30, 30, 33, 31, TRAM))) == ['lawn scraps']
    assert rules(ground(GRASS, (0, 30, 90, 36, PAVE))) == []
    assert rules(ground(ROAD, (30, 30, 33, 32, PAVE))) == []


def test_a_thin_band_counts_when_it_falls_apart():
    pieces = [(10+8*n, 30, 15+8*n, 31, PAVE) for n in range(4)]
    assert rules(ground(ROAD, *pieces)) == ['broken bands']
    assert rules(ground(ROAD, (10, 30, 42, 31, PAVE))) == []
    assert rules(ground(ROAD, *[(a, b, c, b+2, m) for a, b, c, _, m in pieces])) == []


def test_a_kerb_that_begins_at_a_cell_centre_belongs_in_the_raster():
    ids, across, down = ground(ROAD), *np.zeros((2, 92, 92), 'u1')
    across[10, 10] = 34+4   # from the left centre to the middle
    across[20, 10] = 34+49  # from the middle to the right centre
    across[30, 10] = 34+37  # clear of both
    assert np.argwhere(teeth(ids, across, down)).tolist() == [[10, 10], [20, 11]]
    ids[10, 10] = CURB
    assert np.argwhere(teeth(ids, across, down)).tolist() == [[20, 11]]


def test_soil_in_paving_needs_a_tree():
    grate = ground(PAVE, (30, 30, 35, 35, SOIL))
    assert rules(grate) == ['empty grates']
    assert rules(grate, [(10.8, 10.8)]) == []
    assert rules(grate, [(20., 10.8)]) == ['empty grates']


def test_only_walls_that_almost_stand_count_as_leaning():
    def wall(lean):
        return np.array([0, 0, 0, 1000, 0, 0, 1000, 1000, lean, 0, 0, 0, 1000, 1000, lean, 0, 1000, lean])
    assert leaning(wall(0))[0] == 0
    assert leaning(wall(100))[0] > 90
    assert leaning(wall(1000))[0] == 0  # a roof


def test_steep_paving_counts_and_rock_or_a_house_does_not():
    h = np.zeros((21, 21), int)
    h[:, 10:] = 300
    soft, clear = np.full((20, 20), PAVE), np.zeros((20, 20), bool)
    assert [size for *_, size in steep(h, soft, clear)] == [20]
    assert not list(steep(h, np.full((20, 20), ROCK), clear))
    assert not list(steep(h, soft, ~clear))
