"""Small synthetic shells, no survey or network required."""
from types import SimpleNamespace
from collections import Counter

import numpy as np
from shapely import box

from compiler import leikkaus
from compiler.geo import Feature
from compiler.objects import Buildings, prism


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
    np.savez(tmp_path/'b1.npz', identity='[2,null,null]', mesh=prism(f.g, 4, 16))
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


def test_refine_taper_only_with_matching_survey(tmp_path, monkeypatch):
    monkeypatch.setattr(leikkaus, 'DETAIL', tmp_path)
    g = box(0, 0, 20, 20)
    fine = prism(g, 4, 36)
    coarse = fine.copy()
    # Full roof coverage hides an inset base from the collapse check.
    coarse[(coarse[:, :, 1] == 4) & (coarse[:, :, 0] == 0), 0] = 3
    f = Feature('b1', g, dict(mesh_start=0, mesh_count=len(coarse), high=32, ratu=1))

    def packed(mesh):
        blocks = Buildings.__new__(Buildings)
        blocks.city = SimpleNamespace(counts=Counter(), issue=lambda *_: None)
        blocks.colour = {}
        blocks.by_tile, blocks.skyline = {(0, 0): []}, {(0, 0): []}
        blocks.add(f, mesh)
        item = blocks.by_tile[0, 0][0]
        assert item['mesh'] and item['tri'] == blocks.skyline[0, 0][0][8]
        return item['tri']

    original = packed(coarse)
    expected = packed(fine)
    assert original != expected
    for survey in (coarse[::-1], fine + [0, 1, 0], fine):
        np.savez(tmp_path/'b1.npz', identity='[1,null,null]', mesh=survey)
        assert packed(coarse) == (expected if survey is fine else original)

    soffit = np.array([[[0, 10, 0], [3, 10, 0], [0, 10, 20]]])
    arcade = np.concatenate((coarse, soffit))
    f.p['mesh_count'] = len(arcade)
    with_cache = packed(arcade)
    (tmp_path/'b1.npz').unlink()
    assert packed(arcade) == with_cache
