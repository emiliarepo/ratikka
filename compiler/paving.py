"""Paving too narrow for the ground texture, and tree grates that lost their tree.

The finest texture cell is a third of a metre. A band narrower than that shows only
where it covers the middle of a cell, so a straight band breaks up into dashes.
"""
from collections import Counter

import shapely as sh

from .geo import Feature, Layer
from .layout import (ASPHALT_CYCLE, ASPHALT_WALK, CAST_ROAD, CYCLE, FLOWERS, GRASS, PAVE,
                     ROAD, ROADSETTS, SETT, SHRUB, STONE, TRAM, municipal)

BANDS = (ASPHALT_CYCLE, ASPHALT_WALK, CAST_ROAD, CYCLE, PAVE, ROAD, ROADSETTS, SETT, STONE)
THIN = .25   # A band narrower than this joins what lies beside it
BAND = .5    # and one narrower than this is laid this wide
SLIVER = .25 # Half the width of the narrowest piece of track bed
GRATE, SHADE = 'Juuristoritilä', 1.5  # A tree this near stands in the grate


def width(g):
    """Mean width of a long shape."""
    return 2*g.area/max(g.length, 1e-6)


def beside(f, surfaces, skip=()):
    """Material of the ground around a shape: the one that borders most of it, as painted."""
    found = Counter()
    # What streets leave of a mapped road surface is thousands of loose strips over kilometres,
    # so each part of the ring meets only the surfaces that touch it.
    for ring in sh.get_parts(sh.difference(f.g.buffer(.4), f.g.buffer(.02))):
        for other in sorted(surfaces.near(ring), key=lambda o: -o.get('priority')):
            if other is f or other.id in skip:
                continue
            found[other.get('material')] += ring.intersection(other.g).area
            ring = ring.difference(other.g)
            if ring.is_empty:
                break
    return max(found, key=found.get) if found else None


def bands(surfaces):
    """The same surfaces, with bands that the texture can hold."""
    thin = {f.id: width(f.g) for f in surfaces if f.get('material') in BANDS and not f.g.is_empty}
    thin = {key: w for key, w in thin.items() if w < BAND}
    out, counts = [], Counter()
    for f in surfaces:
        w = thin.get(f.id, BAND)
        if w < THIN:
            # Bands often lie next to each other, so ask what is beyond them.
            material = beside(f, surfaces, thin)
            if material is not None:
                f = Feature(f.id, f.g, {**f.p, 'material': material})
                counts['thin_bands'] += 1
        elif w < BAND:
            f = Feature(f.id, f.g.buffer((BAND-w)/2, join_style='mitre'), f.p)
            counts['wide_bands'] += 1
        out.append(f)
    return Layer(out), counts


def blocks_plant(material, plant, streets):
    """A texture cell can straddle a surveyed tree bed and the lane next to it."""
    if material not in (ASPHALT_CYCLE, ROADSETTS):
        return material in (ROAD, TRAM, CYCLE)
    if len(plant) == 6:
        return True
    if streets is None:
        # Packed QA has no survey polygons to disprove a bed or grate.
        return False
    trunk = sh.Point(plant[0], plant[2])
    return not any(f.get('alatyyppi') == GRATE or
                   (municipal(f) in (GRASS, SHRUB, FLOWERS) and f.g.covers(trunk))
                   for f in streets.near(trunk, SHADE))


def fill_grates(surfaces, trees):
    """Pave the grates whose tree is gone, or never was. Returns their number."""
    empty = [f for f in surfaces if f.get('alatyyppi') == GRATE and not trees.touches(f.g, SHADE)]
    names = {f.id for f in empty}
    found = [(f, beside(f, surfaces, names)) for f in empty]
    for f, material in found:
        if material is not None:
            f.p['material'] = material
    return len(found)


def bed(g):
    """Track bed without the slivers that a lawn beside it leaves over."""
    return g.intersection(g.buffer(-SLIVER, join_style='mitre').buffer(SLIVER*1.2, join_style='mitre'))
