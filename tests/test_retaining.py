"""Retaining walls follow one smooth line with a straight top."""
from base64 import b64decode

import numpy as np
import pytest
import shapely as sh

from compiler.layout import GRASS, PAVE, ROAD, ROCK, TRAM
from compiler.retaining import (FAR, HALO, LIP, STEP, SUNK, Lines, align_face, build, clear_houses, cut_teeth, flatten_specks, pull_teeth, straighten,
                                trim, tuck_corners, turned, within)
from scripts.retaining_walls import BACK, FENCE, FRONT, PARAPET, PATH, RAIL, RAILING, SIZE, Ways, encode, guards, outline

z, x = np.mgrid[:64, :64].astype(float)
PAVED = np.full(x.shape, PAVE)
FREE = np.ones(x.shape, bool)


def step(slope, low=10., high=13.):
    return np.where(x > 32+slope*(z-32), high, low)


@pytest.mark.parametrize('slope', [.2, .5, 1., -.7])
def test_a_skew_step_becomes_one_straight_wall(slope):
    h = step(slope)
    walls, dx, dz, _ = build(h, PAVED, FREE)
    wall, = walls
    off = (wall[:, 0]-(32+slope*(wall[:, 1]-32)))/np.hypot(1, slope)
    inner = (wall[:, 1] > 8) & (wall[:, 1] < 56)
    assert np.ptp(off[inner]) < .25
    assert wall[inner, 2] == pytest.approx(10-SUNK, abs=.01) and wall[inner, 3] == pytest.approx(13+LIP, abs=.01)
    # Every moved point lies on its own side, close to the line.
    line = sh.LineString(wall[:, :2])
    moved = ((dx != 0) | (dz != 0)) & (z > 8) & (z < 56)
    assert moved.sum() > 80
    points = sh.points((x+dx)[moved], (z+dz)[moved])
    assert sh.distance(line, points).max() < FRONT
    # So the wall hides the face of the ground.
    assert sh.covers(outline(wall[:, :2]).buffer(.02), points).all()


def test_the_body_stands_in_front_of_the_line_and_carries_the_ground_behind():
    wall = build(step(0), PAVED, FREE)[0][0]
    west, _, east, _ = outline(wall[:, :2]).bounds
    assert wall[:, 0] == pytest.approx(32.5, abs=.01)
    assert (32.5-west, east-32.5) == pytest.approx((FRONT, BACK), abs=.02)


def test_a_wall_smeared_by_the_survey_stands_upright():
    h = np.interp(x-.3*z, [18, 22], [10., 14.])
    walls, _, _, out = build(h, PAVED, FREE)
    assert len(walls) == 1
    inner = np.s_[8:56, :]
    assert ((out[inner] < 10.1) | (out[inner] > 13.9)).all()
    assert np.median(walls[0][:, 3]-walls[0][:, 2]) == pytest.approx(4+LIP+SUNK, abs=.1)


@pytest.mark.parametrize('up', [1, -1])
def test_no_teeth_stay_behind_beside_a_smeared_wall(up):
    # A face as surveyed beside a street in the north, eight metres wide.
    face = [45, 45.2, 45.5, 46.1, 46.9, 47.8, 48.8, 49.9, 50.8, 51.6, 52.1, 52.4, 52.5]
    h = np.interp(up*(x-32-.14*(z-32)), np.arange(-6, 7), face)
    line = np.array([[32-.14*32, 0], [32+.14*31, 63]])
    walls, _, _, out = build(h, PAVED, FREE, [line])
    assert len(walls) == 1
    # Walking up to the wall, the ground never climbs and drops again.
    rows = out[12:52, ::up]
    assert (np.maximum.accumulate(rows, axis=1)-rows).max() < .15


def test_ground_that_rises_away_from_a_smeared_wall_stays():
    # A street falls towards the wall, and the terrace on top falls away from it.
    away = 32+.3*(z-32)-x
    h = np.interp(away, [-30, -1.2, 1.2, 30], [12.5, 14, 10, 11.5])
    walls, _, _, out = build(h, PAVED, FREE)
    assert walls
    assert np.abs(out-h)[np.abs(away) > 4].max() < .06


def test_a_terrace_in_front_of_a_wall_stays():
    h = np.where(x > 34, 14., np.where(x > 31, 12., 10.))
    out = build(h, PAVED, FREE)[3]
    assert (out[12:52] == h[12:52]).all()


def test_a_steep_grass_bank_beside_a_path_stays_a_bank():
    # As surveyed beside a street in Pasila.
    bank = np.interp(x, np.arange(20, 33), [24, 24, 24, 24, 23.6, 22.8, 21.7, 20.4, 19.8, 19.2, 18.7, 18.4, 18.2])
    paint = np.where(x > 27.5, PAVE, GRASS)
    walls, dx, _, out = build(bank, paint, FREE)
    assert not walls and not dx.any() and (out == bank).all()
    # A wall in grass that the survey smeared over three metres still stands.
    assert build(np.interp(x, [25, 28], [14., 10.]), paint, FREE)[0]


def test_a_noisy_ground_gives_a_straight_top():
    rng = np.random.default_rng(3)
    h = step(.4)+rng.normal(0, .06, x.shape)+.03*z
    wall = build(h, PAVED, FREE)[0][0]
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(wall[:, :2], axis=0).T))]
    inner = (s > 6) & (s < s[-1]-6)
    fit = np.polyfit(s[inner], wall[inner, 3], 1)
    assert np.abs(wall[inner, 3]-np.polyval(fit, s[inner])).max() < .08


def test_a_round_terrace_closes_and_no_triangle_turns_over():
    rng = np.random.default_rng(1)
    h = np.where(np.hypot(x-32, z-30) < 15, 14., 10.)+rng.normal(0, .02, x.shape)
    walls, dx, dz, _ = build(h, PAVED, FREE)
    assert len(walls) == 1 and np.hypot(*(walls[0][0, :2]-walls[0][-1, :2])) < 1
    assert np.hypot(dx, dz).max() <= FAR+1e-6
    none = np.zeros(h.shape, bool)
    assert turned(dx, dz, none, none).sum() < 40  # Only points of one level may close up
    assert not turned(dx, dz, h > 12, h < 12).any()


def test_slopes_soil_water_and_low_kerbs_stay():
    for h, paint, free in ((10+.6*x, PAVED, FREE), (10+.5*np.clip(x-30, 0, 6), PAVED, FREE),
                           (step(.4), np.full(x.shape, GRASS), FREE), (step(.4, -1.6, 2.), PAVED, step(.4, 0, 1) > 0),
                           (step(.4, 10, 10+STEP*.6), PAVED, FREE)):
        walls, dx, dz, _ = build(h, paint, free)
        assert not walls and not dx.any() and not dz.any()


def test_two_tiles_meet_at_their_border():
    # A wall across a border at lattice column HALO+16 of one window and HALO of the next.
    z, x = np.mgrid[:80, :80].astype(float)
    full = np.where(z > 40+.3*(x-40), 13., 10.)
    a = [p for w in build(full[:, :64], np.full((80, 64), PAVE), np.ones((80, 64), bool))[0] for p in within(w, 32)]
    b = [p for w in build(full[:, 16:], np.full((80, 64), PAVE), np.ones((80, 64), bool))[0] for p in within(w, 48)]
    at = 40.
    pa = np.concatenate(a)
    pb = np.concatenate(b)+(16, 0, 0, 0)
    pa, pb = pa[np.argsort(pa[:, 0])], pb[np.argsort(pb[:, 0])]
    for q in (1, 2, 3):
        assert np.interp(at, pa[:, 0], pa[:, q]) == pytest.approx(np.interp(at, pb[:, 0], pb[:, q]), abs=.02)


def test_straighten_keeps_corners_and_drops_the_rest():
    s = np.linspace(0, 10, 41)
    rows = np.column_stack((s, np.maximum(0, s-5), s*0, s*0+3))
    out = straighten(rows, .05)
    assert len(out) == 3 and out[1, 0] == pytest.approx(5)


def test_packing_keeps_the_index_and_centimetres():
    dx, dz = np.zeros((193, 193)), np.zeros((193, 193))
    dx[2, 5], dz[192, 192] = -.41, .85
    raw = np.frombuffer(b64decode(encode(dx, dz)), dtype=[('n', '<u2'), ('x', 'i1'), ('z', 'i1')])
    assert raw.tolist() == [(2*193+5, -41, 0), (193*193-1, 0, 85)]
    assert HALO >= 12


def test_a_guard_stands_where_people_walk_above_a_drop():
    # Runs south with the higher ground east of it, as the client draws it.
    wall = np.column_stack((np.full(121, 60.), 40+np.arange(121)*.5, np.full(121, 2.), np.full(121, 6.)))
    paint = np.zeros((SIZE, SIZE), 'u1')
    assert [g for _, g in guards(wall, paint)] == [0]
    paint[:, 61:64] = PAVE
    assert [g for _, g in guards(wall, paint)] == [RAILING]
    paint[:, 55:60] = ROAD
    assert [g for _, g in guards(wall, paint)] == [PARAPET]
    low = wall-np.array([0, 0, 0, 3.5])
    assert [g for _, g in guards(low, paint)] == [0]
    # The wall is a metre high, of which half a metre shows above the ground.
    assert [g for _, g in guards(wall-np.array([0, 0, 0, 3.]), paint)] == [0]
    # A bridge goes on over the middle.
    parts = guards(wall, paint, np.abs(wall[:, 1]-70) < 2)
    assert [g for _, g in parts] == [PARAPET, 0, PARAPET]
    assert np.array_equal(parts[0][0][-1], parts[1][0][0])


def test_a_fin_beside_a_cutting_goes_and_a_bank_stays():
    z, x = np.mgrid[:60, :60]
    near, grass, paved = np.ones(z.shape, bool), np.full(z.shape, GRASS), np.full(z.shape, PAVE)
    fin = 22+6.*((abs(x-30) < 2) & (abs(z-30) < 4))
    assert trim(fin, near, grass).max() == 22 and trim(fin, near, paved).max() == 22
    assert trim(fin, ~near, grass).max() == 28
    # The bank of a path is as narrow, and runs on.
    bank = 22+6.*(abs(x-30) < 2)
    assert np.array_equal(trim(bank, near, paved), bank)
    assert trim(bank, near, grass)[30, 30] == 22
    # The paving of a bridge can leave a stripe on a ridge with no path below.
    below = (z > 20) & (z < 40)
    assert np.array_equal(trim(bank, near, paved, below), np.where(below, 22, bank))
    low = 22+2.*(abs(x-30) < 2)
    assert np.array_equal(trim(low, near, paved, below), low)
    # The survey can leave a whole pier cap after the narrow fins are gone.
    cap = 22+8.*(abs(x-30) < 4)
    assert np.array_equal(trim(cap, near, paved), cap)
    assert np.array_equal(trim(cap, near, paved, below), np.where(below, 22, cap))
    assert np.array_equal(trim(cap, near, paved, below & (x != 30))[:, 30], cap[:, 30])
    # A hill, a terrace and a gentle knoll are ground.
    for h in (22+6.*(np.hypot(x-30, z-30) < 6), 22+6.*(x > 30), 22+np.maximum(0, 1-np.hypot(x-30, z-30)/5)):
        assert np.abs(trim(h, near, grass)-h).max() < 1.2


def test_only_the_tooth_left_by_the_cut_goes():
    bank = np.full((16, 16), 9.)
    bank[:8, :] = 15.
    bank[8:11, 3] = 15.        # A narrow ridge already in the survey
    cut = bank.copy()
    cut[7, 6:10] = 9.
    cut[7, 11:] = 9.
    expected = cut.copy()
    expected[7, 10] = 9.       # The rest of the upper edge still has support
    assert np.array_equal(cut_teeth(bank, cut), expected)
    assert np.array_equal(cut_teeth(cut, cut), cut)
    cut[8, 10] = -1.6
    assert np.array_equal(cut_teeth(bank, cut), cut)


def test_ground_inside_a_house_follows_the_street_outside():
    # A house stands on the edge of a terrace, 3 m above the street in the west.
    h = np.full((30, 30), 8.)
    h[:, 12:] = 11.
    floor = np.full(h.shape, np.inf)
    floor[5:25, 13:23] = 8.
    out = clear_houses(h, floor)
    # The ledge of one metre goes with the wall. The terrace beyond the house stays.
    assert (out[8:22, 12:15] == 8).all() and (out[:, 24:] == 11).all()
    assert (out[:3] == h[:3]).all() and (out[8:22, 17:] == 11).all()
    # With its floor above the terrace, the house shows the ground below it.
    assert (clear_houses(h, np.where(np.isinf(floor), floor, 12.))[8:22, 13:] == 11).all()


def test_a_bank_and_a_walkway_beside_a_house_stay():
    x = np.arange(30.)
    floor = np.full((30, 30), np.inf)
    floor[5:25, 15:25] = 5.
    bank = np.tile(np.clip(x*.6, 0, 9), (30, 1))
    assert np.array_equal(clear_houses(bank, floor)[:, :15], bank[:, :15])
    walkway = np.where(np.tile(x, (30, 1)) < 11, 5., 8.)
    assert np.array_equal(clear_houses(walkway, floor), walkway)


def test_a_speck_in_paving_goes_and_a_terrace_corner_stays():
    h, paint = np.full((30, 30), 5.), np.full((30, 30), PAVE)
    h[10, 10:12] = 7.
    h[20:, 20:] = 7.
    out = flatten_specks(h, paint)
    assert (out[8:13, 8:14] == 5).all() and np.array_equal(out[15:], h[15:])
    assert np.array_equal(flatten_specks(h, np.full((30, 30), GRASS)), h)


def test_a_single_paving_point_above_every_neighbour_is_no_kerb():
    h = np.full((30, 30), 8.)
    h[5, 5] += .5
    h[10, 10:12] += .5
    h[15, 15] += .18
    h[20, 20] += .4
    paint = np.full(h.shape, PAVE)
    paint[20, 20] = GRASS
    want = h.copy()
    want[5, 5] = 8.
    assert np.array_equal(flatten_specks(h, paint), want)


GRASSY = np.full(x.shape, GRASS)
LINE = np.array([[32., 10.], [32., 50.]])


@pytest.mark.parametrize('line', [LINE, LINE[::-1]])
def test_a_mapped_wall_stands_on_its_line_whichever_way_it_was_drawn(line):
    # The survey smears three metres of drop over the grass, a metre beside the line.
    h = np.interp(x, [31.5, 34.5], [10., 13.])+np.random.default_rng(4).normal(0, .04, x.shape)
    walls, dx, _, out = build(h, GRASSY, FREE, [line])
    wall, = walls
    assert np.abs(wall[:, 0]-32).max() < .01 and np.ptp(wall[:, 1]) > 36
    assert np.median(wall[:, 2]) == pytest.approx(10-SUNK, abs=.15)
    assert np.median(wall[:, 3]) == pytest.approx(13+LIP, abs=.15)
    # The higher ground lies on the left of its way, and starts right behind the face.
    assert (wall[-1, 1]-wall[0, 1])*-1 < 0
    assert np.median(out[15:45, 33]) > 12.8 and np.median(out[15:45, 31]) < 10.2
    assert dx[15:45].any()


def test_a_mapped_wall_reaches_the_sloping_ground_behind_it():
    # Three metres of wall, and a meadow that goes on rising above it.
    h = np.interp(x, [30.5, 33.5, 63.5], [10., 13., 22.])
    (wall,), _, _, out = build(h, GRASSY, FREE, [LINE])
    # The ground right behind it does not stand over its top.
    assert np.median(wall[:, 3]) > np.median(out[15:45, 34])


def test_nearest_of_no_points_is_empty():
    assert [len(v) for v in Lines([LINE]).nearest(np.empty((0, 2)))] == [0]*4


def test_a_mapped_line_without_a_drop_gives_no_wall():
    for h in (np.full(x.shape, 10.), 10+.6*x, step(0, 10, 10+STEP*.6)):
        walls, dx, dz, out = build(h, GRASSY, FREE, [LINE])
        assert not walls and not dx.any() and np.array_equal(out, h)


def test_a_mapped_wall_takes_the_place_of_a_guess():
    h = np.where(x > 33, 13., 10.)
    assert build(h, PAVED, FREE)[0][0][30, 0] == pytest.approx(33.5, abs=.1)
    # Both faces of a thick wall are on the map, and the guess goes on where the map ends.
    walls = build(h, PAVED, FREE, [LINE, LINE+(.5, 0)])[0]
    middle = [w for w in walls if ((w[:, 1] > 20) & (w[:, 1] < 40)).any()]
    assert len(middle) == 1 and np.abs(middle[0][:, 0]-32).max() < .6


def test_the_step_between_two_mapped_walls_joins_them():
    mapped = [np.array([(32., 4), (32, 28)]), np.array([(32., 33), (32, 60)])]
    walls, *_ = build(step(0), PAVED, FREE, mapped)
    ends = sorted(tuple(np.sort(w[[0, -1], 1]).round()) for w in walls)
    # One goes on past each end of the map too.
    assert ends == [(0, 4), (4, 28), (28, 33), (33, 60), (60, 63)]


def test_an_opening_for_a_guess_leaves_the_mapped_wall_whole():
    mapped = [np.array([(32., 4), (32, 60)])]
    free = FREE.copy()
    free[28:34] = False
    whole, *_ = build(step(0), PAVED, free, mapped, FREE)
    cut, *_ = build(step(0), PAVED, free, mapped)
    long, short = (max(np.ptp(w[:, 1]) for w in walls) for walls in (whole, cut))
    assert long == 56 and short < 30


def test_a_mapped_wall_ends_where_the_ground_belongs_to_something_else():
    free = z < 30
    wall, = build(np.where(x > 32, 13., 10.), GRASSY, free, [LINE])[0]
    assert wall[:, 1].max() < 31


def test_a_drop_at_the_very_end_of_a_mapped_line_is_no_wall():
    h = np.where((x > 32) & (z > 49.2), 13., 10.)
    assert all(len(w) >= 4 for w in build(h, GRASSY, FREE, [LINE])[0])


def test_a_quay_beside_a_mapped_wall_is_not_its_drop():
    # The wall holds up a bench on the promenade, four metres from the edge of the quay.
    h = np.where(x > 28, 13., 9.)
    walls, _, _, out = build(h, GRASSY, FREE, [LINE])
    assert not walls and np.array_equal(out, h)


@pytest.mark.parametrize('kind, above, height, guard', [
    (PAVE, 0, 1.3, RAILING), (PAVE, 0, .9, 0), (PAVE, FENCE, .9, RAILING), (PAVE, FENCE, .5, 0), (PAVE, RAIL, 3, 0),
    (ROAD, 0, 1.6, 0), (ROAD, 0, 2.3, RAILING), (GRASS, 0, 4, 0), (GRASS, PATH, 1.3, RAILING)])
def test_a_railing_needs_a_reason(kind, above, height, guard):
    wall = np.column_stack((np.full(81, 60.), 40+np.arange(81)*.5, np.full(81, 2-SUNK), np.full(81, 2+height+LIP)))
    paint = np.full((SIZE, SIZE), GRASS, 'u1')
    paint[:, 61:] = kind
    assert [g for _, g in guards(wall, paint, above=np.full(81, above, 'u1'))] == [guard]


def test_the_map_tells_what_runs_along_the_top():
    wall = np.column_stack((np.full(81, 60.), 40+np.arange(81)*.5, np.full(81, 2.), np.full(81, 6.)))
    line = sh.LineString([(63, 0), (63, 60)])
    ways = Ways(paths=[line], fences=[sh.LineString([(60, 70), (60, 90)])])
    found = ways.above(wall)
    assert (found[:40] == PATH).all() and (found[62:] == FENCE).all()
    # Below the wall a path is no reason.
    assert not Ways(paths=[sh.LineString([(57, 0), (57, 99)])]).above(wall).any()


def test_a_railing_opens_for_a_bridge_and_leaves_no_stub():
    wall = np.column_stack((np.full(121, 60.), 40+np.arange(121)*.5, np.full(121, 2.), np.full(121, 6.)))
    paint = np.full((SIZE, SIZE), PAVE, 'u1')
    crossed = np.zeros(121, bool)
    crossed[40:44] = crossed[47:60] = True
    assert [(len(part), g) for part, g in guards(wall, paint, crossed)] == [(41, PARAPET), (21, 0), (61, PARAPET)]


def test_a_wall_that_ends_inside_a_stair_opens_for_it():
    stair = Ways([sh.LineString([(0, 0), (0, 12)])], [1.])

    def openings(*points):
        return len(stair.through(np.column_stack((points, np.zeros((len(points), 2))))))
    assert openings((.5, 5), (4, 5)) == 1 and openings((-4, 5), (4, 5)) == 1
    # So is one along its middle, which leaves no room on either side.
    assert openings((.1, 3), (.2, 9)) == 1
    # One that stops beside the stair, runs along its side or stands behind its end is not in the way.
    assert not openings((1.5, 5), (5, 5)) and not openings((.7, 3), (.8, 9)) and not openings((-3, 12.3), (.5, 12.3))


def test_a_wall_close_to_the_middle_of_a_path_opens_all_along_it():
    path = Ways([sh.LineString([(0, 0), (0, 40)])], [1.])

    def gap(*points):
        return sh.union_all(path.through(np.column_stack((points, np.zeros((len(points), 2))))))
    # It bends in beside the path for ten metres and never crosses its line.
    open_ = gap((5, 5), (.4, 8), (.4, 18), (5, 21))
    assert open_.covers(sh.LineString([(.4, 8), (.4, 18)])) and not open_.intersects(sh.Point(0, 30))
    # A wall at the edge of the path stays, and so does one across its end.
    assert gap((.9, 5), (.9, 20)).is_empty and gap((-3, 40.3), (3, 40.3)).is_empty


def uneven():
    """A paved terrace four metres above a street, with a face from west to east."""
    h = np.full((40, 40), 6.)
    h[20:] = 2.
    return h


@pytest.mark.parametrize('side', [1, -1])
def test_a_row_of_teeth_or_pits_joins_the_ground_beside_it(side):
    before = uneven()*side+10
    after = before.copy()
    # A slanting row holds together only at its corners.
    for n in range(5):
        after[24+n, 14-n] += 4*side
    after[30, 30] += 4*side
    free = np.ones(before.shape, bool)
    grass = np.zeros(before.shape, 'u1')
    assert np.array_equal(pull_teeth(before, after, grass, free, free), before)
    # Where it was there before, only paved ground lost it.
    assert np.array_equal(pull_teeth(after, after, grass, free, free), after)
    assert np.array_equal(pull_teeth(after, after, np.full(before.shape, PAVE, 'u1'), free, free), before)
    assert np.array_equal(pull_teeth(after, after, np.where(grass == 0, ROCK, 0).astype('u1'), free, free), after)
    assert np.array_equal(pull_teeth(before, after, grass, ~free, ~free), after)


def test_edges_corners_and_ridges_are_no_teeth():
    h = uneven()
    z, x = np.mgrid[:40, :40]
    h[(x-z > 5) & (z < 20)] = 9.  # A slanting face
    h[26:31, 5:9] = 5.            # A block with corners
    h[24:36, 20:22] = 4.          # A bank two points wide
    free, paint = np.ones(h.shape, bool), np.full(h.shape, PAVE, 'u1')
    assert np.array_equal(pull_teeth(uneven(), h, paint, free, free), h)
    h[34, 25:30] += [.3, .6, .9, .6, .3]  # A bump of the survey
    assert np.array_equal(pull_teeth(h, h, paint, free, free), h)


def test_a_paved_drop_keeps_its_levels_and_dies_into_the_bank():
    from compiler.retaining import face, ledges
    h = step(.6)
    wall, = ledges(h, PAVED, FREE)
    dx, dz = np.zeros_like(h), np.zeros_like(h)
    rows = face(wall, h, dx, dz)
    np.testing.assert_allclose(rows[[0, -1], 3]-rows[[0, -1], 2], .15)
    np.testing.assert_array_equal(rows[:, :2], wall[:, :2])
    assert np.array_equal(h, step(.6))
    assert not turned(dx, dz, h > 11, h < 11).any()
    assert np.abs([dx, dz]).max() <= FAR
    line = sh.LineString(rows[:, :2])
    moved = (dx != 0) | (dz != 0)
    assert moved.sum() > 80
    assert sh.distance(line, sh.points((x+dx)[moved], (z+dz)[moved])).max() < FRONT


def test_a_natural_cliff_gradual_bank_and_road_across_a_drop_keep_their_ground():
    from compiler.retaining import ledges
    assert not list(ledges(step(.5), np.full_like(PAVED, GRASS), FREE))
    assert not list(ledges(10+.4*x, PAVED, FREE))
    assert not list(ledges(step(.5, high=10.95), PAVED, FREE))
    free = FREE.copy()
    free[25:36] = False
    walls = list(ledges(step(.5), PAVED, free))
    assert len(walls) == 2
    assert all(not ((w[:, 1] > 25) & (w[:, 1] < 35)).any() for w in walls)


def test_a_path_and_a_door_keep_their_openings_across_a_roadside_wall():
    from types import SimpleNamespace
    from scripts.retaining_walls import clear_faces
    way = sh.LineString([(15, -8), (15, 8)])
    empty = sh.STRtree([])
    stage = SimpleNamespace(ways=Ways([way], [1.2]), bridges=Ways(), rails=empty, berths=empty, decks=empty,
                            landings=empty, crossed=lambda row: np.zeros(len(row), bool))
    wall = np.array([[x, 0, 5, 8] for x in range(50)], float)
    door = sh.Point(32, 0).buffer(1.5)
    kept = list(clear_faces(stage, wall, [door]))
    assert len(kept) == 3
    for part in kept:
        body = outline(part[:, :2])
        assert body.disjoint(way.buffer(1.2)) and body.disjoint(door)


def test_a_wall_crossing_a_tile_edge_uses_one_profile_for_both_sides():
    from scripts.compact_tiles import put_heights
    from scripts.retaining_walls import fit_faces, layers
    z, x = np.mgrid[:193, :193]
    line = np.array([[p, 100-.5*(p-192), 8-SUNK, 10+LIP] for p in np.arange(170., 218., .5)])
    grids = []
    for i in range(2):
        tile = dict(i=i, k=0, hPlanes='')
        put_heights(tile, np.where(z < 100-.5*(x+i*192-192), 1000, 800).astype('<i2'))
        assert fit_faces(tile, [line]) > 15
        assert len(tile['walls']) == len(tile['retaining']) == 1
        grids.append(layers(tile))
    assert np.array_equal(grids[0][:, -1], grids[1][:, 0])


def test_a_wall_end_never_turns_into_the_lane_beside_it():
    from compiler.retaining import face
    wall = np.array([[x, 30, 8, 10] for x in range(10, 52)], float)
    lane = Ways([sh.LineString([(0, 27.9), (62, 27.9)])], [2.2])
    h = np.where(z < 30, 10., 8.)
    rows = face(wall, h, np.zeros_like(h), np.zeros_like(h))
    assert not lane.through(rows, np.inf)
    assert outline(rows[:, :2]).distance(lane.tree.geometries[0]) == pytest.approx(2.1-FRONT-.01)


def test_a_partial_face_leaves_the_connected_bank_alone():
    from compiler.retaining import ledges, whole_drop
    h = step(.5)
    wall, = ledges(h, PAVED, FREE)
    assert whole_drop(wall, h, PAVED)
    assert not whole_drop(wall[:len(wall)//2], h, PAVED)
    assert not whole_drop(wall, h, np.where(h > 11, ROAD, TRAM))
    kerb = wall.copy()
    kerb[:, 3] = kerb[:, 2]+SUNK+LIP+.3
    assert not whole_drop(kerb, h, PAVED)


def test_a_diagonal_low_corner_stays_behind_the_mapped_wall_when_one_axis_reaches_its_limit():
    wall = np.linspace([20., 2., 7., 12.], [38., 62., 7., 12.], 61)
    distance = x-20-.3*(z-2)
    h = np.where(distance > -.25, 12., 7.)
    dx, dz = np.zeros_like(x), np.zeros_like(x)
    align_face(wall, h, dx, dz, mapped=True)
    corners = (distance >= -1.5) & (distance < -1) & (z > 6) & (z < 56)
    assert np.min((distance+dx-.3*dz)[corners])/np.hypot(1, .3) > -.3
    assert max(abs(dx).max(), abs(dz).max()) <= FAR


def test_paving_meets_both_sides_of_a_wall_beside_steps():
    wall = np.array([[32.5, 6, 10, 13], [32.5, 56, 10, 13]])
    h = step(0)
    h[29, 32] = 10.59
    h[35, 32] = 10.4
    fixed = np.zeros_like(FREE)
    fixed[35, 32] = True
    dx, dz = np.zeros_like(h), np.zeros_like(h)
    tuck_corners([wall], h, dx, dz, FREE, fixed)
    assert h[29, 32] == 10
    assert h[35, 32] == 10.4
    assert dx[35, 32] == dz[35, 32] == 0
    assert 32.2 < 32+dx[32, 32] < 32.5 < 33+dx[32, 33] < 32.8
    assert not dx[:, :32].any() and not dx[:, 34:].any() and not dz.any()
    assert not turned(dx, dz, FREE, FREE).any()


def test_a_wall_end_keeps_the_grade_and_an_ordinary_path_stays_put():
    wall = np.array([[32.5, 6, 10, 13], [32.5, 56, 10, 13], [32.5, 56, 10, 13]])
    h = step(0)
    h[55:57, 33] -= .64
    h[55:57, 34] -= 1.24
    dx, dz = np.zeros_like(h), np.zeros_like(h)
    before = h.copy()
    tuck_corners([wall], h, dx, dz, FREE, ~FREE)
    np.testing.assert_array_equal(h, before)
    h = 10+x*.04+z*.02
    dx.fill(0)
    dz.fill(0)
    before = h.copy()
    tuck_corners([wall], h, dx, dz, FREE, ~FREE)
    np.testing.assert_array_equal(h, before)
    assert not dx.any() and not dz.any()


def test_levelling_paving_does_not_make_a_new_metre_high_edge():
    wall = np.array([[32.5, 6, 10, 13], [32.5, 56, 10, 13]])
    h = step(0)
    h[29, 32] = 10.15
    h[29, 31] = 11.14
    tuck_corners([wall], h, np.zeros_like(h), np.zeros_like(h), FREE, ~FREE)
    assert h[29, 32] == 10.15


def test_surveyed_return_keeps_its_corner_only_with_both_shelves():
    from compiler.retaining import WET, held

    # A two-metre bank spread over ten metres. Only the middle run
    # is sharp enough to find without looking at both shelves.
    h = 10+2*np.clip((np.minimum(x-32, 29-z)+2)/10, 0, 1)
    line = np.array([[35, 20], [32, 20], [32, 29], [35, 29]])
    assert not list(held(h, line, FREE))
    for direction in (line, line[::-1]):
        (wall,) = held(h, direction, FREE, [])
        assert np.allclose(wall[[0, -1], :2], [[32, 20], [35, 29]])
        assert np.allclose(wall[:, 2:], [10, 10.8])
        assert not list(held(h, direction, FREE & (z < 24), []))
        assert not list(held(np.where(z < 18, WET, h), direction, FREE, []))
        assert not list(held(np.full_like(h, 10.), direction, FREE, []))


def test_a_long_supported_wall_stays_identical():
    from compiler.retaining import held

    extra = []
    ordinary, = held(step(0), LINE, FREE)
    candidate, = held(step(0), LINE, FREE, extra)
    assert not extra and np.array_equal(candidate, ordinary)


def test_a_new_peak_or_dip_outside_the_masonry_keeps_the_old_tile():
    from scripts.compact_tiles import put_heights
    from scripts.retaining_walls import clear_return

    def tile(delta):
        t = {'i': 0, 'k': 0, 'hPlanes': None}
        h = np.full((193, 193), 800, '<i2')
        h[50, 50] += delta
        put_heights(t, h)
        return t

    assert clear_return(Ways(), tile(0), tile(5))
    for delta in (-90, 90):
        assert not clear_return(Ways(), tile(0), tile(delta))
        assert clear_return(Ways(), tile(delta), tile(0))


def test_yard_stair_needs_a_return_two_landings_and_a_clear_flight():
    from types import SimpleNamespace
    from scripts.compact_tiles import put_heights
    from scripts.retaining_walls import yard_steps

    stair = sh.LineString([(50, 50), (50, 54)])
    wall = sh.LineString([(52, 50), (52, 54), (52.8, 54)])
    ways = Ways([stair], [1.8], [wall], stairs=[0])
    ways.uphill[0] = 20
    ways.wall_ids[0] = 10
    empty = sh.STRtree([])
    stage = SimpleNamespace(ways=ways, decks=empty, berths=empty, rails=empty, landings=empty)

    def fitted(top):
        row = [0, [v for a, b in wall.coords for v in (a, b, 10-SUNK, 12+LIP)]]
        tile = {'i': 0, 'k': 0, 'hPlanes': None, 'plants': [], 'props': [], 'retaining': [row]}
        h = np.full((193, 193), 1000, '<i2')
        h[55:] = top
        put_heights(tile, h)
        yard_steps(stage, tile)
        return tile.get('steps', [])

    flight, = fitted(1200)
    assert flight['source'] == ['w10', 'w20']
    assert flight['axis'] == [50, 50, 50, 54, 3.7, 10, 12, 12]
    assert not fitted(1000)
    stage.rails = sh.STRtree([sh.LineString([(48, 52), (53, 52)])])
    assert not fitted(1200)
    stage.rails = empty
    ways.uphill[0] = 0
    assert not fitted(1200)


def test_opposing_returns_preserve_an_unmapped_climb():
    from scripts.retaining_walls import staggered_walk

    wall = np.array([[10, 10], [13, 10], [13, 14], [16, 14]])
    assert staggered_walk(wall, z*.2, (0, 0))
    assert staggered_walk(wall[::-1], z*.2, (0, 0))
    assert not staggered_walk(wall, z*.8, (0, 0))
    wall[-1, 0] = 10
    assert not staggered_walk(wall, z*.2, (0, 0))


def test_cut_faces_preserve_area_and_meet_at_two_independent_heights():
    from scripts.retaining_walls import cut_ground

    z, x = np.indices((193, 193))
    grid = np.stack((x, z), axis=2)
    line = sh.LineString([(20.5, 20.2), (20.5, 26.1)])
    faces = cut_ground(line, np.zeros_like(x), grid, lambda p, y, side: 2 if side > 0 else 0)
    levels = set()
    for index, *row in faces:
        parts = np.reshape(row, (-1, 3, 3))
        assert sum(sh.Polygon(t[:, :2]).area for t in parts) == pytest.approx(.5)
        for t in parts:
            assert not sh.Polygon(t[:, :2]).buffer(-1e-6).intersects(line)
            for a, b, y in t:
                if a == 20.5 and b == 22:
                    levels.add(y)
    assert levels == {0, 2}
    assert not cut_ground(sh.LineString([(20, 20), (20, 24)]), np.zeros_like(x), grid, None)


def test_a_wall_on_level_paving_stays_out_and_a_low_shelf_needs_no_rail():
    from scripts.compact_tiles import put_heights
    from scripts.retaining_walls import supported_wall

    def shelf(rise):
        row = [0, [40.5, 40., 9.6, 11.6, 40.5, 48., 9.6, 11.6], RAILING]
        t = {'i': 0, 'k': 0, 'hPlanes': None, 'retaining': [row]}
        h = np.full((193, 193), 1000, '<i2')
        h[:, 41:] += rise
        put_heights(t, h)
        return t, row

    for rise in (0, 40):
        t, _ = shelf(rise)
        assert not supported_wall({}, t)
    t, row = shelf(60)
    assert supported_wall({}, t)
    assert len(row) == 2
    assert np.allclose(row[1][3::4], 10.48+LIP, atol=.002)
    t, row = shelf(150)
    assert supported_wall({}, t)
    assert row[2] == RAILING
    assert row[1][3::4] == [11.6, 11.6]


def test_a_low_wall_ends_with_the_drop_in_both_directions():
    from scripts.compact_tiles import put_heights
    from scripts.retaining_walls import outline, trim_low_tips
    for direction in (1, -1):
        wall = np.array([[40., 40., 9., 10.2], [40., 48., 9., 10.2]])[::direction]
        row = [0, wall.ravel().tolist()]
        tile = {'i': 0, 'k': 0, 'hPlanes': None, 'retaining': [row]}
        h = np.full((193, 193), 1000, '<i2')
        h[42:47, :] = 900
        put_heights(tile, h)
        ring = list(outline(wall[:, :2]).exterior.coords)[:-1]
        blocks = [['rw', [ring]]]
        assert trim_low_tips({}, tile, blocks)
        assert np.allclose(sorted(row[1][1::4]), [41.1, 46.9], atol=.05)
        z = np.array(blocks[0][1][0])[:, 1]
        assert z.min() > 41 and z.max() < 47
