"""Year and cladding of plain extrusions from the HSY building register.

These facts only choose the look of a building in the client. They stay out of
the source features, so heights, footprints and finishes are compiled as before.
Run compiler/sources/buildings/fetch.py first. Without its pages nothing is joined.
"""
import json

import numpy as np
import shapely as sh
from shapely.geometry import shape

from .geo import CACHE, ORIGIN

PAGES = CACHE/'buildings'
CLADDING = {'Tiili': 'brick', 'Puu': 'wood'}
# The two outlines must be the same building, not a neighbour or a whole row.
OVERLAP = .5


class Register:
    def __init__(self, features=()):
        rows = [(shape(f['geometry']), f['properties']) for f in features if f['geometry']]
        self.facts = [(p.get('kavu'), CLADDING.get(p.get('julkisivu_s'))) for _, p in rows]
        self.outlines = np.array([sh.make_valid(sh.transform(g, lambda c: (c-ORIGIN)*[1, -1]))
                                  for g, _ in rows], dtype=object)
        self.index = sh.STRtree(self.outlines)

    @classmethod
    def read(cls, pages=PAGES):
        return cls(f for path in sorted(pages.glob('[0-9]*.json'))
                   for f in json.loads(path.read_bytes())['features'])

    def match(self, geometry):
        """Return the construction year and cladding, each None when unknown."""
        outline = sh.make_valid(geometry)
        hits = self.index.query(outline)
        if not len(hits):
            return None, None
        shared = sh.area(sh.intersection(self.outlines[hits], outline))
        joint = sh.area(self.outlines[hits])+outline.area-shared
        best = int(np.argmax(shared/np.maximum(joint, 1e-6)))
        if shared[best] <= OVERLAP*joint[best]:
            return None, None
        year, cladding = self.facts[hits[best]]
        return year if type(year) is int and 1700 < year < 2030 else None, cladding
