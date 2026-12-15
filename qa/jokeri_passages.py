"""Private survey regression. Run python -m qa.jokeri_passages."""
import json
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np
import shapely as sh
from scipy.ndimage import map_coordinates

from compiler import jokeri, jokeri_grade, jokeri_passages as passages, jokeri_platforms
from compiler.geo import CACHE, Feature, Layer, compact, xz
from compiler.terrain import project_rail


def audit(city):
    # The high-detail X54 with the collector at the nominal contact wire
    # measures 2.70 x 5.50 m. Include a lateral swept allowance on bends.
    pairs = list(passages.pairs(city.land))
    assert len(pairs) == 12
    compact([deck.p for deck in city.crossings])
    models = list(city.crossings)
    assert sum(bool(d.get('lining')) for d in models) == 2
    vertical, lateral = [], []
    for pair in pairs:
        for rail, row in pair:
            line = sh.LineString(rail.pose(np.arange(row['start'], row['end'], .5))[:, [0, 2]])
            decks = city.crossings.near(line)
            assert decks, row
            for deck in decks:
                for kind, _, xyz in deck.get('faces'):
                    vertices = np.asarray(xyz).reshape(-1, 3)
                    d, _, h = project_rail(rail, vertices[:, ::2])
                    near = d < 12
                    if near.any():
                        vertical.append((vertices[near, 1]-deck.get('depth')-h[near]).min())
                for side in deck.get('lining', []):
                    points = np.asarray(side)
                    lateral.append(line.distance(sh.LineString(points[:, ::2])))
                    _, _, h = project_rail(rail, points[:, ::2])
                    vertical.append((points[:, 1]-.54-h).min())
                for x, _, z, *_ in deck.get('supports'):
                    lateral.append(sh.Point(x, z).distance(line)-2.5)
            if row['kind'] == 'underpass':
                assert all(any(deck.g.intersects(city.ways.by_id[key].g) for deck in decks)
                           for key in row['ways'])
    assert min(vertical) > 6.3, min(vertical)
    assert min(lateral) > 1.85, min(lateral)
    print(f'{len(models)} decks, minimum sampled overhead {min(vertical):.3f} m, '
          f'wall or bearing offset {min(lateral):.3f} m')


def check_floor(pair, area):
    # A high terrain return at either end must never form a portal barrier.
    x, z, end_x, end_z = np.rint(area.buffer(30).bounds).astype(int)
    shape = (end_z-z+1, end_x-x+1)
    land = SimpleNamespace(h=np.full(shape, 50., dtype='f'), water=np.zeros(shape, bool))
    with patch.multiple('compiler.landings', X0=x, Z0=z, X1=end_x, Z1=end_z):
        passages.floor(land, pair, area)
    for rail, row in pair:
        pose = rail.pose(np.arange(row['start']-16, row['end']+16, .5))
        for offset in (-1.6, 0, 1.6):
            ground = map_coordinates(land.h, [pose[:, 2]+offset*pose[:, 3]-z,
                                              pose[:, 0]-offset*pose[:, 4]-x], order=1)
            assert np.max(abs(ground-pose[:, 1]+.035)) < .1, row


def fixture():
    profile = jokeri.load()
    jokeri_platforms.fit(profile)
    inventory = jokeri_grade.fit(profile)
    for route in profile.routes.values():
        route.finish()
    refs = {ref for rows in inventory.values() for row in rows
            if row['kind'] == 'underpass' for ref in row['ways']}
    ways = []
    with (CACHE/'extent/osm/features.jsonl').open() as stream:
        for line in stream:
            if not line.startswith('["w'):
                continue
            key, tags, coords = json.loads(line)
            if key in refs:
                ways.append(Feature(key, sh.LineString(xz(coords)), tags))
    land = SimpleNamespace(jokeri=profile, jokeri_inventory=inventory,
                           height=lambda xy: np.full(len(xy), 22., dtype='f'))
    city = SimpleNamespace(land=land, ways=Layer(ways), streets=Layer([]))
    models = []
    for pair in passages.pairs(land):
        sides = passages.corridor(pair)
        area = sh.Polygon(np.vstack((sides[0], sides[1][::-1]))[:, ::2])
        assert area.is_valid
        check_floor(pair, area)
        if pair[0][1]['kind'] == 'tunnel':
            models.append(passages.tunnel(city, pair, sides, area))
        else:
            models.extend(passages.overhead(city, pair, area))
    city.crossings = Layer(models)
    return city


if __name__ == '__main__':
    audit(fixture())
