"""Small synthetic shells, no survey or network required."""
from base64 import b64decode
from collections import Counter
import hashlib
from types import SimpleNamespace

import numpy as np
from shapely import Polygon, box

from compiler import leikkaus
from compiler.geo import Feature
from compiler.objects import Buildings, building_data, prism


def keep(folder, identity, mesh):
    leikkaus.save(folder/'shells.npz', [('b0', [9, None, None], mesh[:2]), ('b1', identity, mesh)])
    leikkaus.shells.cache_clear()


def test_diagonal_and_missing_footprint_are_both_required():
    g = box(0, 0, 20, 20)
    diagonal = np.array([[[0, 0, 0], [20, 0, 0], [0, 12, 20]]], float)
    assert leikkaus.collapsed(g, diagonal)
    assert not leikkaus.collapsed(g, prism(box(0, 0, 8, 20), 0, 12))
    assert not leikkaus.collapsed(g, np.concatenate((prism(g, 0, 12), diagonal)))


def test_open_centre():
    g = box(0, 0, 20, 20).difference(box(7, 7, 13, 13))
    mesh = prism(g, 4, 21)
    assert leikkaus.coverage(g, mesh) == 1
    assert leikkaus.coverage(box(7, 7, 13, 13), mesh) == 0


def test_offline_fallback_and_stale_identity(tmp_path, monkeypatch):
    monkeypatch.setattr(leikkaus, 'DETAIL', tmp_path)
    f = Feature('b1', box(0, 0, 20, 20), dict(mesh_start=0, mesh_count=1, high=12, ratu=1))
    tri = np.array([[[0, 4, 0], [20, 4, 0], [0, 16, 20]]], float)
    city = SimpleNamespace(counts=Counter(), issue=lambda *_: None)
    blocks = Buildings.__new__(Buildings)
    blocks.city, blocks.colour = city, {}
    blocks.by_tile, blocks.skyline = {(0, 0): []}, {(0, 0): []}
    blocks.add(f, tri)
    item = blocks.by_tile[0, 0][0]
    assert (item['mesh'], item['base'], item['top']) == (False, 4, 16)
    keep(tmp_path, [2, None, None], prism(f.g, 4, 16))
    assert leikkaus.replacement(f) is None


def test_reject_oversized_refinement():
    assert not leikkaus.compatible(box(0, 0, 20, 20), prism(box(0, 0, 22, 20), 0, 12))

def test_large_fold_cannot_hide_behind_mostly_covered_footprint():
    g = box(0, 0, 20, 20)
    wall = np.array([[[0, 0, 0], [20, 0, 0], [0, 12, 12]]], float)
    fixture = np.concatenate((prism(box(0, 0, 17.6, 20), 0, 12), wall))
    footprint_coverage = leikkaus.coverage(g, fixture)
    assert .85 < footprint_coverage < .90
    assert leikkaus.collapsed(g, fixture)
    assert not leikkaus.collapsed(g, fixture[:-1])


def test_replace_leaning_walls_only_with_matching_survey(tmp_path, monkeypatch):
    monkeypatch.setattr(leikkaus, 'DETAIL', tmp_path)
    g = box(0, 0, 20, 20)
    fine = prism(g, 4, 36)
    coarse = fine.copy()
    # Full roof coverage hides an inset base from the collapse check.
    coarse[(coarse[:, :, 1] == 4) & (coarse[:, :, 0] == 0), 0] = 3
    f = Feature('b1', g, dict(mesh_start=0, mesh_count=len(coarse), high=32, ratu=1))

    refined = {}

    def packed(mesh):
        blocks = Buildings.__new__(Buildings)
        blocks.city = SimpleNamespace(counts=Counter(), issue=lambda *_: None)
        blocks.colour = {}
        blocks.by_tile, blocks.skyline, blocks.distant = {(0, 0): []}, {(0, 0): []}, {}
        blocks.add(f, mesh)
        item = blocks.by_tile[0, 0][0]
        assert item['mesh'] and item['tri'] == blocks.skyline[0, 0][0][8]
        refined.update(blocks.distant)
        return item['tri']

    original = packed(coarse)
    expected = packed(fine)
    assert original != expected
    for survey in (coarse[::-1], fine + [0, 3, 0], fine):
        keep(tmp_path, [1, None, None], survey)
        assert packed(coarse) == (expected if survey is fine else original)
        assert bool(refined) == (survey is fine)
    # A house that stands upright keeps its own mesh.
    keep(tmp_path, [1, None, None], np.concatenate((fine, fine[:2])))
    assert packed(fine) == expected


def test_a_house_with_a_station_door_stands_upright_once_the_client_knows_that_shell(tmp_path, monkeypatch):
    monkeypatch.setattr(leikkaus, 'DETAIL', tmp_path)
    monkeypatch.setattr('compiler.objects.named', lambda: {'b1'})
    monkeypatch.setattr(leikkaus, 'named', lambda: {'b1'})
    g = box(0, 0, 20, 20)
    fine = prism(g, 4, 36)
    coarse = fine.copy()
    coarse[(coarse[:, :, 1] == 4) & (coarse[:, :, 0] == 0), 0] = 3
    f = Feature('b1', g, dict(mesh_start=0, mesh_count=len(coarse), high=32, ratu=1))
    keep(tmp_path, [1, None, None], fine)

    def packed(pins):
        monkeypatch.setattr(leikkaus, 'pins', lambda: pins)
        blocks, issues = Buildings.__new__(Buildings), []
        blocks.city = SimpleNamespace(counts=Counter(), issue=lambda f, kind, *_: issues.append(kind))
        blocks.colour = {}
        blocks.by_tile, blocks.skyline, blocks.distant = {(0, 0): []}, {(0, 0): []}, {}
        blocks.add(f, coarse)
        assert blocks.city.counts['mesh'] == len(blocks.by_tile[0, 0]) == 1
        assert bool(blocks.distant) == bool(issues)
        return blocks.by_tile[0, 0][0]['tri'], issues

    middle = [96, 0, 96]
    published, upright = (building_data(mesh, middle)['tri'] for mesh in (coarse, fine))
    assert packed(set()) == (published, [])
    assert packed({hashlib.sha256(b64decode(upright)).hexdigest()}) == (upright, ['refinedShell'])


def test_an_outdated_footprint_does_not_refuse_the_finer_survey():
    registered, built = box(0, 0, 20, 20), prism(box(0, 0, 24, 20), 0, 12)
    assert not leikkaus.compatible(registered, built)
    assert leikkaus.compatible(registered, built, built[:, ::-1])
    assert not leikkaus.compatible(registered, built, prism(registered, 0, 12))


def test_steep_roofs_and_low_plinths_do_not_lean():
    roof = np.array([[[0, 10, 0], [20, 10, 0], [0, 16, 3]]], float)
    plinth = np.array([[[0, 0, 0], [20, 0, 0], [0, 2, .2]]], float)
    wall = np.array([[[0, 0, 0], [20, 0, 0], [0, 12, 1]]], float)
    assert leikkaus.leaning(np.concatenate((roof, plinth, prism(box(0, 0, 20, 20), 0, 12)))) == 0
    assert 120 < leikkaus.leaning(wall) < 121


def test_houses_that_the_client_names_keep_their_mesh():
    # Lasipalatsi's pavilion, which the station cuts a door into face by face.
    assert 'b832738' in leikkaus.named()


def test_distant_house_loses_small_parts_and_stays_upright():
    house = prism(box(0, 0, 20, 12), 0, 15)
    chimney, bay = prism(box(5, 5, 5.8, 5.8), 15, 16), prism(box(8, -.6, 10, 0), 3, 12)
    far = leikkaus.distant(np.concatenate((house, chimney, bay)))
    assert len(house) <= len(far) < len(house)+len(chimney)+len(bay)
    assert leikkaus.leaning(far) == 0
    assert (far.min((0, 1)) == house.min((0, 1))-[0, 0, .6]).all() or (far.min((0, 1)) == house.min((0, 1))).all()


def test_skyline_draws_the_simple_shape():
    blocks = Buildings.__new__(Buildings)
    row = lambda name: [0, 9, 'modern', [], name, 1, None, None, 'near', None, False, [[0, 1]]]
    blocks.skyline = {(0, 0): [row('b1'), row('b2')]}
    blocks.distant = {'b1': dict(tri='far', wide=True)}
    blocks.simplify_skyline()
    first, second = blocks.skyline[0, 0]
    assert first[8:] == ['far', None, True] and second == row('b2')


def pieces_of(mesh):
    normal = np.cross(mesh[:, 1]-mesh[:, 0], mesh[:, 2]-mesh[:, 0])
    walls = mesh[abs(normal[:, 1]) < 1e-6][:, :, [0, 2]]
    return np.ptp(walls, axis=1)


def test_round_wall_gets_pieces_that_hold_a_window():
    turn = np.linspace(0, np.pi, 80)
    # The tileset file holds whole millimetres.
    ring = [*np.column_stack((20*np.cos(turn), 20*np.sin(turn))).round(3), [-20, -15], [20, -15]]
    mesh = prism(Polygon(ring), 0, 12)
    out = leikkaus.chords(mesh)
    assert np.hypot(*pieces_of(mesh).T).min() < 1
    assert np.hypot(*pieces_of(out).T).min() > 2
    assert leikkaus.leaning(out) == 0 and len(out) < len(mesh)
    # Only whole corners move, along the wall, so the house keeps its shape.
    assert {tuple(p) for p in out.reshape(-1, 3).round(6)} <= {tuple(p) for p in mesh.reshape(-1, 3).round(6)}
    assert leikkaus.compatible(Polygon(ring), out)


def test_bays_and_square_corners_stay():
    ring = [(0, 0), (10, 0), (10, 1), (11, 1), (11, 0), (20, 0), (20, 12), (0, 12)]
    mesh = prism(Polygon(ring), 0, 9)
    np.testing.assert_array_equal(leikkaus.chords(mesh), mesh)
