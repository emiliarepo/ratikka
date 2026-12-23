"""Retaining walls follow one smooth line with a straight top."""
from base64 import b64decode

import numpy as np
import pytest
import shapely as sh

from compiler.layout import GRASS, PAVE, ROAD
from compiler.retaining import FAR, HALO, LIP, STEP, SUNK, build, clear_houses, flatten_specks, straighten, trim, turned, within
from scripts.retaining_walls import BACK, FRONT, PARAPET, RAILING, SIZE, encode, guards, outline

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
    # A hill, a terrace and a gentle knoll are ground.
    for h in (22+6.*(np.hypot(x-30, z-30) < 6), 22+6.*(x > 30), 22+np.maximum(0, 1-np.hypot(x-30, z-30)/5)):
        assert np.abs(trim(h, near, grass)-h).max() < 1.2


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
