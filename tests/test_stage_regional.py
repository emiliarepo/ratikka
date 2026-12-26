from base64 import b64encode
import gzip

import numpy as np
import pytest

from scripts import stage_regional as stage
from scripts.city_release_v2 import body, canonical, sha
from scripts.compact_tiles import planes


def encoded(values):
    return b64encode(values.tobytes()).decode()


def test_only_interior_trench_source_samples_change():
    heights = np.full((193, 193), 530, dtype='<i2')
    tile = {'hPlanes': planes(encoded(heights))}
    assert stage.restore_trench(tile, [[194, 532, 500], [195, 530, 511]]) == 1
    heights[1, 1] = 532
    np.testing.assert_array_equal(stage.unpack_heights(tile['hPlanes']), heights)
    for index, old in [(0, 531), (193, 529), (195, 533)]:
        with pytest.raises(ValueError, match='drift or seam'):
            stage.restore_trench(tile, [[index, old, 500]])


def test_single_mall_owner_preserves_neighbour_and_collision():
    # The archived X exceeds int16 even though the regional X fits.
    vertices = np.tile([18000, 417, 1000], (1335, 1)).astype('<i2')
    old = dict(id=stage.MALL, wide=True, rings=[], base=4.18, top=16.78,
               tri=encoded((vertices + np.array([19200, 1, 0])).astype('<i4')))
    new = dict(id=stage.MALL, rings=[], base=4.17, top=16.77, tri=encoded(vertices), kind='office')
    walls = [[stage.MALL, []]]
    platform = dict(buildings=[], walls=walls.copy())
    neighbour = dict(buildings=[{'id': 'other'}, new], walls=walls.copy())
    donor = dict(buildings=[old])
    stage.restore_mall(platform, neighbour, donor)
    assert platform == dict(buildings=[dict(old, kind='office')], walls=walls)
    assert neighbour == dict(buildings=[{'id': 'other'}], walls=walls)
    neighbour['buildings'].append(new)
    with pytest.raises(ValueError, match='ownership'):
        stage.restore_mall(platform, neighbour, donor)
    platform['buildings'].clear()
    vertices[0, 2] += 1
    new['tri'] = encoded(vertices)
    with pytest.raises(ValueError, match='geometry'):
        stage.restore_mall(platform, neighbour, donor)


def test_compact_round_trip(tmp_path):
    source, target = tmp_path / 'raw', tmp_path / 'packed'
    for root in source, target:
        (root / 'tiles').mkdir(parents=True)
    heights = np.arange(193**2, dtype='<i2')
    raw = dict(i=-1, k=2, version=1, h=encoded(heights), props=['test'])
    (source / 'tiles/-1_2.rc').write_bytes(gzip.compress(canonical(raw)))
    name, digest = stage.pack((source, target, '-1_2'))
    data = (target / name).read_bytes()
    assert sha(data) == digest
    tile = body(data)
    tile['h'] = encoded(stage.unpack_heights(tile.pop('hPlanes')))
    assert tile == raw


def test_reject_wrong_atlas_bounds_platforms_and_digest(monkeypatch):
    bounds = [-19200, -19008, 12672, 4800]
    platforms = [dict(track='12-0')] * 363
    atlas = dict(version=1, bounds=[-19200, -19008, 12700, 5900],
                 relief=dict(bounds=bounds), platforms=platforms)
    raw = canonical(atlas)
    monkeypatch.setattr(stage, 'ATLAS', sha(raw))
    assert stage.checked_atlas(raw, bounds, platforms) == raw
    with pytest.raises(ValueError, match='digest'):
        stage.checked_atlas(raw + b' ', bounds, platforms)
    with pytest.raises(ValueError, match='bounds'):
        stage.checked_atlas(raw, bounds[1:], platforms)
    with pytest.raises(ValueError, match='platforms'):
        stage.checked_atlas(raw, bounds, platforms[:-1])


def test_fail_closed_before_writing(tmp_path):
    with pytest.raises(ValueError, match='inside input'):
        stage.stage(tmp_path, tmp_path, tmp_path, tmp_path / 'new')
    with pytest.raises(FileExistsError):
        stage.stage(tmp_path / 'city', tmp_path / 'archive', tmp_path / 'routes', tmp_path)
    with pytest.raises(ValueError, match='compact regional'):
        stage.assemble(tmp_path, tmp_path, tmp_path, tmp_path, {})
    assert not list(tmp_path.iterdir())
