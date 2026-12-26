"""Year, cladding and storeys of plain extrusions from the HSY building register.

Year and cladding only choose the look of a building in the client. Storeys and floor
area give a height to a building that nobody has measured (building_heights.py).
Run compiler/sources/buildings/fetch.py first. Without its pages nothing is joined.
"""
from functools import lru_cache
import json

import numpy as np
import shapely as sh
from shapely.geometry import shape

from .geo import CACHE, ORIGIN

PAGES = CACHE/'buildings'
CLADDING = {'Tiili': 'brick', 'Puu': 'wood'}
# The two outlines must be the same building, not a neighbour or a whole row.
OVERLAP = .5
UNKNOWN = 999999999


class Register:
    def __init__(self, features=()):
        rows = [(shape(f['geometry']), f['properties']) for f in features if f['geometry']]
        self.facts = [(p.get('kavu'), CLADDING.get(p.get('julkisivu_s'))) for _, p in rows]
        self.sizes = [(p.get('kerrosten_lkm'), p.get('kerala')) for _, p in rows]
        self.outlines = np.array([sh.make_valid(sh.transform(g, lambda c: (c-ORIGIN)*[1, -1]))
                                  for g, _ in rows], dtype=object)
        self.index = sh.STRtree(self.outlines)

    @classmethod
    def read(cls, pages=PAGES):
        return cls(f for path in sorted(pages.glob('[0-9]*.json'))
                   for f in json.loads(path.read_bytes())['features'])

    def find(self, geometry):
        """Index of the building with this outline, or None."""
        outline = sh.make_valid(geometry)
        hits = self.index.query(outline)
        if not len(hits):
            return None
        shared = sh.area(sh.intersection(self.outlines[hits], outline))
        joint = sh.area(self.outlines[hits])+outline.area-shared
        best = int(np.argmax(shared/np.maximum(joint, 1e-6)))
        return int(hits[best]) if shared[best] > OVERLAP*joint[best] else None

    def match(self, geometry):
        """Return the construction year and cladding, each None when unknown."""
        row = self.find(geometry)
        if row is None:
            return None, None
        year, cladding = self.facts[row]
        return year if type(year) is int and 1700 < year < 2030 else None, cladding

    def size(self, geometry):
        """Return the storeys and the floor area in square metres, each None when unknown."""
        row = self.find(geometry)
        if row is None:
            return None, None
        floors, area = self.sizes[row]
        return (floors if type(floors) is int and 1 <= floors <= 45 else None,
                area if type(area) is int and 0 < area < UNKNOWN else None)


@lru_cache(maxsize=1)
def shared():
    """The register, read once for heights and looks."""
    return Register.read()
