"""The bake books who owns each point of the ground and which pass wrote it, and changes no height."""
import importlib.util
import time
import zipfile
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler import height_owners as ho, terrain
from compiler.geo import Feature, Layer, T
from compiler.objects import centimetres

spec = importlib.util.spec_from_file_location('qa_height_owners', Path(__file__).parents[1]/'qa/height_owners.py')
qa = importlib.util.module_from_spec(spec)
spec.loader.exec_module(qa)
N = T+1


@pytest.fixture(params=[256, 7])
def land(request, monkeypatch):
    monkeypatch.setattr(ho, 'STRIP', request.param)
    monkeypatch.setattr(terrain, 'VERTICES', terrain.Affine.translation(-.5, -.5))
    land = terrain.Land.__new__(terrain.Land)
    land.x0 = land.z0 = 0
    land.h, land.water = np.full((N, N), 5, 'f4'), np.zeros((N, N), bool)
    land.heights = ho.Heights(land)
    return land


PAVING = np.add.outer(np.arange(N), np.arange(N)).astype('u1')


def rows(land):
    return land.heights.passes[-1]


def test_a_stronger_owner_keeps_its_ground_whatever_the_order(land):
    street, track = sh.box(-.4, 9.6, 192.4, 14.4), sh.box(49.6, -.4, 52.4, 192.4)
    for claims in ([(track, ho.TRACK), (street, ho.STREET)], [(street, ho.STREET), (track, ho.TRACK)]):
        land.heights = ho.Heights(land)
        land.heights.claim(claims)
        owner = land.heights.owner.all()
        assert owner[12, 10] == ho.STREET and owner[12, 51] == ho.TRACK
        assert owner[30, 51] == ho.TRACK and owner[30, 10] == ho.SOIL


def test_a_pass_is_booked_and_its_heights_stay(land):
    land.heights.claim([(sh.box(-.4, 9.6, 192.4, 14.4), ho.STREET), (sh.box(49.6, -.4, 52.4, 192.4), ho.TRACK)])
    kept = land.h.copy()
    kept[10:20, 40:60] = 5.5
    with land.writing('solver', ho.STREET):
        land.put(np.s_[10:20, 40:60], 5.5)
    assert (land.h == kept).all()
    row = rows(land)
    assert row['points'] == dict(soil=85, street=85, track=30)
    assert row['refused'] == 30 and sum(q[2] for q in row['places']) == 30
    assert (land.heights.writer.all()[10:20, 40:60] == 1).all() and land.heights.writer.all().sum() == 200
    # A pass that changes nothing takes nothing.
    with land.writing('idle', ho.SOIL):
        land.put(np.s_[10:20, 40:60], 5.5)
    assert rows(land)['points'] == {} and land.heights.writer.all().max() == 1


def test_an_authored_place_that_spills_over_a_street_is_listed(land):
    # The hill of the Pasila bridge once covered the streets in front of a tunnel.
    land.heights.claim([(sh.box(-.4, 9.6, 192.4, 14.4), ho.STREET)])
    with land.writing('hill', ho.AUTHORED):
        land.put(np.s_[12:40, 100:120], 9)
    row = rows(land)
    assert row['refused'] == 0 and row['points']['street'] == 60
    assert max(q[3] for q in row['places']) == 4 and sum(q[2] for q in row['places']) == 60
    assert [q for q in ho.report([row]) if 'took 60 street up to 4.0 m' in q]
    assert (land.heights.owner.all()[12:40, 100:120] == ho.AUTHORED).all()


def test_a_new_step_on_a_way_is_found_once_and_an_old_one_is_not(land):
    land.heights.claim([(sh.box(-.4, 9.6, 192.4, 14.4), ho.PATH)])
    with land.writing('wall', ho.SOIL):
        land.put(np.s_[:, 100:], 7)
    assert sum(q[2] for q in rows(land)['steps']) == 5 and rows(land)['steps'][0][3] == 2
    with land.writing('lift', ho.SOIL):
        land.put(np.s_[:], land.h+.5)
    assert rows(land)['steps'] == []
    # A step along the seam of two strips, on paving only.
    with land.writing('ledge', ho.SOIL):
        land.put(np.s_[14:], land.h[14:]+3)
    assert sum(q[2] for q in rows(land)['steps']) == N


def test_nobody_writes_the_ground_outside_a_named_pass(land):
    view = land.h[10:20]
    for write in (lambda: land.h.__setitem__((3, 3), 9), lambda: view.fill(9), lambda: np.add(view, 1, out=view)):
        with pytest.raises(ValueError, match='read-only'):
            write()
    with pytest.raises(RuntimeError, match='Name the pass'):
        land.put((3, 3), 9)
    with pytest.raises(RuntimeError, match='inside solver'), land.writing('solver', ho.STREET), land.writing('hill', ho.SOIL):
        pass
    assert (land.h == 5).all()


def test_every_form_of_index_is_booked(land):
    mask = np.zeros((N, N), bool)
    mask[190, 7] = True
    for where in ((4, 4), np.s_[20:22, 5:7], (np.array([30, 180]), np.array([1, 2])), mask, (np.array([[40], [41]]), np.array([3, 4])),
                  np.s_[-3:-2, :2]):
        before = land.h.copy()
        with land.writing('spot', ho.SOIL):
            land.put(where, 6)
        assert sum(rows(land)['points'].values()) == (land.h != before).sum() > 0


def test_a_pass_before_the_map_is_counted_once_the_owners_are_known(land):
    land.heights = ho.Heights(land, waiting=True)
    with land.writing('terrace', ho.AUTHORED):
        land.put(np.s_[12:14, 100:110], 5.1)
    with land.writing('bed', ho.TRACK):
        land.put(np.s_[12:14, 100:105], 6)
    land.heights.claim([(sh.box(-.4, 9.6, 192.4, 14.4), ho.STREET)])
    _, terrace, bed = land.heights.passes
    assert terrace['points'] == dict(street=20) and terrace['apart'] == {}
    assert bed['points'] == bed['apart'] == dict(authored=10) and bed['refused'] == 10


def test_archive_bytes_do_not_depend_on_the_clock(land, tmp_path, monkeypatch):
    monkeypatch.delenv('SOURCE_DATE_EPOCH', raising=False)
    land.heights.pave(PAVING)

    def saved_at(seconds):
        monkeypatch.setattr(time, 'time', lambda: seconds)
        land.heights.save(tmp_path, [(0, 0)])
        return (tmp_path/ho.FILE).read_bytes()

    assert saved_at(1700000000) == saved_at(1700000004)
    with zipfile.ZipFile(tmp_path/ho.FILE) as archive:
        assert all(m.compress_type == zipfile.ZIP_DEFLATED for m in archive.infolist())


def test_the_records_come_back_and_know_other_heights(land, tmp_path):
    land.heights.claim([(sh.box(-.4, 9.6, 192.4, 14.4), ho.STREET)])
    with land.writing('solver', ho.STREET):
        land.put(np.s_[12, 30], 6)
    land.heights.save(tmp_path, [(0, 0)])
    saved = ho.Saved(tmp_path/ho.FILE)
    assert saved.paving('0_0') is None
    land.heights.pave(PAVING)
    land.heights.save(tmp_path, [(0, 0)])
    saved = ho.Saved(tmp_path/ho.FILE)
    owner, writer = saved.tile('0_0', centimetres(land.h))
    assert (owner == land.heights.owner.all()).all() and writer[12, 30] == 1 and writer.sum() == 1
    assert [p['name'] for p in saved.about['passes']] == ['survey', 'solver']
    assert (saved.paving('0_0') == PAVING).all()
    # A tile of a published city, or one that a later step replaced, is left alone.
    for tile in (saved.tile('0_0', centimetres(land.h+1)), saved.tile('5_5')):
        assert (tile[0] == ho.AUTHORED).all() and not tile[1].any()


def test_a_street_drawn_as_grass_is_listed(land):
    land.heights.claim([(sh.box(-.4, 9.6, 192.4, 14.4), ho.STREET)])
    ground = np.full((N, N), 7, 'u1')
    ground[:, 100:] = 1
    assert land.heights.bare(ground, (0, 1)) and all(x >= 100 and 10 <= z <= 14 for x, z, _ in land.heights.unpaved)
    ground[10:15] = 7
    assert land.heights.bare(ground, (0, 1)) == 0


def test_only_what_lies_on_the_ground_owns_it(monkeypatch):
    def way(name, z, **tags):
        return Feature(name, sh.LineString([(0, z), (90, z)]), tags)
    route = SimpleNamespace(key='1-0', xy=np.column_stack((np.arange(91.), np.full(91, 100.))),
                            station=np.arange(91.))
    bridges = [dict(ranges={'1-0': (30, 60)})]
    ways = [way('street', 0, highway='residential'), way('stair', 10, highway='steps'),
            way('bridge', 20, highway='residential', bridge='yes', layer='1'),
            way('tunnel', 30, highway='primary', tunnel='yes', layer='-1'),
            way('floor', 40, highway='footway', level='1'), way('rail', 50, railway='rail'),
            way('dip', 80, highway='service', layer='-1'), way('viaduct', 60, railway='rail', bridge='yes', layer='1'),
            Feature('square', sh.LineString([(0, 70), (9, 70), (9, 79), (0, 70)]), dict(highway='pedestrian', area='yes'))]
    platform = Feature('stop', sh.box(100, 0, 130, 3), {})
    city = SimpleNamespace(land=SimpleNamespace(routes=[route], bridges=[dict(b, s0=0, s1=0, r0=0, r1=0) for b in bridges]),
                           tracks=Layer([]), platforms=Layer([platform]), bridges=Layer([]),
                           streets=Layer([Feature('s1', sh.box(0, 200, 9, 209), dict(paatyyppi='Ajorata'))]),
                           ways=Layer(ways))
    found = list(ho.mapped(city))

    def owner(x, z):
        return max((n for g, n in found if g.covers(sh.Point(x, z))), default=ho.SOIL)
    assert [owner(45, z) for z in (0, 10, 20, 30, 40, 50, 60)] == \
        [ho.STREET, ho.STAIR, ho.SOIL, ho.SOIL, ho.SOIL, ho.TRACK, ho.SOIL]
    # A street a layer down that no tunnel covers lies open.
    assert owner(45, 80) == ho.STREET
    assert owner(8, 72) == ho.PATH and owner(4, 204) == ho.STREET and owner(115, -1) == ho.PLATFORM
    assert [owner(x, 100) for x in (10, 45, 80)] == [ho.TRACK, ho.SOIL, ho.TRACK]


def test_a_step_of_the_stage_is_held_against_the_owners(land, tmp_path):
    from compiler.geo import pack
    land.heights.claim([(sh.box(-.4, 9.6, 192.4, 14.4), ho.PATH)])
    land.heights.save(tmp_path, [(0, 0)])
    folders = [tmp_path/n for n in ('raw', 'before', 'after')]
    for folder in folders:
        (folder/'tiles').mkdir(parents=True)
        if folder.name == 'after':
            with land.writing('stage', ho.SOIL):
                land.put(np.s_[8:12, 60:70], 6.5)
        pack(folder/'tiles/0_0.rc', dict(h=centimetres(land.h)))
    tally, unknown = qa.compare(ho.Saved(tmp_path/ho.FILE), *folders, ho.SOIL)
    assert not unknown and tally.row()['points'] == dict(soil=20, path=20) and tally.row()['refused'] == 20
    # The step crosses the path at both ends of the raised part and along it.
    assert sum(q[2] for q in tally.row()['steps']) == 2*2+10


def test_a_packed_grid_comes_back(land):
    rng = np.random.default_rng(1)
    for grid in (rng.integers(-32768, 32768, (9, 31), 'i2'), rng.integers(0, 256, (9, 31), 'u1')):
        packed = ho.Packed()
        for n in range(3):
            packed.put(n, grid[n*3:n*3+3])
        assert (packed.all() == grid).all() and (packed.get(1, True) == grid[3:7]).all()
        assert len(packed.get(2, True)) == 3
