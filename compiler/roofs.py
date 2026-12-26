"""Measured heights for buildings without a shell, from the City of Espoo's 3D model.

Run compiler/sources/roofs/fetch.py first. Without its file nothing is measured.
"""
from functools import lru_cache
from hashlib import sha256
import json
from pathlib import Path

import numpy as np
import shapely as sh

from .geo import CACHE, ORIGIN

ROOFS = CACHE/'roofs/espoo.json'
PARTS = Path(__file__).parent/'overrides/espoo_roofs.json'
COVERED = .6  # Share of an outline that the model must know
WHOLE = .6    # Share of a building of the model that must lie in the outline
LEVEL = 4.    # A roof with less spread than this has the same height in every part of the building
PART = .1     # A smaller share of the outline says nothing about the ground


def local(outline):
    return sh.make_valid(sh.transform(sh.from_wkt(outline), lambda c: (c-ORIGIN)*[1, -1]))


class Roofs:
    def __init__(self, rows=(), profiles=None):
        # A wall that starts at 0.00 m has no measured ground.
        rows = [r for r in rows if abs(r['low']) > .05]
        self.low, self.roof, self.high, self.spread = np.array(
            [[r['low'], r['roof'], r['high'], r['spread']] for r in rows], float).reshape(-1, 4).T
        self.outlines = np.array([local(r['outline']) for r in rows], dtype=object)
        self.areas, self.index = sh.area(self.outlines), sh.STRtree(self.outlines)

        self.towers = {}
        if profiles:
            for n, r in enumerate(rows):
                if r['spread'] >= 8:
                    levels = profiles.get(sha256(r['outline'].encode()).hexdigest())
                    if levels:
                        self.towers[n] = [(y, local(wkt)) for y, wkt in levels]

    @classmethod
    def read(cls, path=ROOFS):
        if not path.is_file():
            return cls()
        return cls(json.loads(path.read_bytes()), json.loads(PARTS.read_bytes())['roofs'])

    def parts(self, footprint):
        """Concentric roof levels for one complete building. Keep the street walls of the map."""
        if not footprint.is_valid:
            return None
        for n in self.index.query(footprint):
            if n not in self.towers:
                continue
            overlap = self.outlines[n].intersection(footprint).area
            if overlap < .75*max(footprint.area, self.areas[n]):
                continue
            levels = self.towers[n]
            # A roof below the lintel is often a projecting foundation or an open deck.
            if levels[0][0] < 3:
                continue
            result = [(levels[0][0], footprint)]
            for height, shape in levels[1:]:
                previous = result[-1][1]
                upper = previous.intersection(shape)
                # Omit eaves and tiny slivers along a wall shared with the floor below.
                upper = upper.buffer(-.35, join_style='mitre').buffer(.35, join_style='mitre').intersection(previous)
                if upper.area < max(.08*footprint.area, 60) or previous.area-upper.area < .07*footprint.area:
                    break
                result.append((height, upper))
            if len(result) > 1:
                return result
        return None

    def heights(self, geometry):
        """Mean height of the roof and height of its highest part above the lowest wall, and whether the outline is only a
        small part of a larger building. None where the model has no such building."""
        outline = sh.make_valid(geometry)
        hits = self.index.query(outline)
        if not len(hits):
            return None
        shared = sh.area(sh.intersection(self.outlines[hits], outline))
        # Part of a larger building can be its tower or its lobby.
        whole = shared >= WHOLE*self.areas[hits]
        known = whole | (self.spread[hits] < LEVEL)
        hits, shared, whole = hits[known], shared[known], whole[known]
        if shared.sum() < COVERED*outline.area:
            return None
        large = hits[shared >= PART*outline.area]
        if not len(large):
            return None
        low = self.low[large].min()
        mean, high = np.average(self.roof[hits], weights=shared)-low, self.high[large].max()-low
        return round(float(mean), 2), round(float(high), 2), bool(shared[whole].sum() < shared.sum()/2)


@lru_cache(maxsize=1)
def shared():
    return Roofs.read()
