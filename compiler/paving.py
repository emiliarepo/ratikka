"""Paving too narrow for the ground texture, and tree grates that lost their tree.

The finest texture cell is a third of a metre. A band narrower than that shows only
where it covers the middle of a cell, so a straight band breaks up into dashes.
"""
from collections import Counter

import shapely as sh

from .geo import Feature, Layer
from .layout import (ASPHALT_CYCLE, ASPHALT_WALK, CAST_ROAD, CYCLE, PAVE,
                     ROAD, ROADSETTS, SETT, STONE, TRAM, municipal)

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


TRAFFIC = (ROAD, CAST_ROAD, ROADSETTS, CYCLE, ASPHALT_CYCLE)
PAVED_PLANT_EXCLUDED = (*TRAFFIC, TRAM)
TREE_MARGIN = .30  # Survey uncertainty at the edge of a lane, in metres


def mapped_tree(key):
    # Register trees and OSM nodes have numeric IDs. Generated rows include niemi-*.
    return key.startswith(('t', 'n')) and key[1:].isdigit()


def blocks_trunk(city, trunk):
    """Keep measured trunks at the verge. Compare the point before centimetre packing."""
    nearby = city.streets.near(trunk, SHADE)
    if any(f.get('alatyyppi') == GRATE for f in nearby):
        return False
    survey = [(f, material) for f in nearby if f.g.covers(trunk) and (material := municipal(f)) is not None]
    if survey:
        if any(material not in TRAFFIC for _, material in survey):
            return False
        return any(f.g.boundary.distance(trunk) > TREE_MARGIN for f, _ in survey)
    # Elsewhere use the last visible surface in the same order as the ground painter.
    layers = sorted(city.surfaces.near(trunk), key=lambda f: f.get('priority'))
    return bool(layers and layers[-1].get('material') in TRAFFIC and
                layers[-1].g.boundary.distance(trunk) > TREE_MARGIN)


def keep_tree(city, plant):
    """Rebuild the trees used for planting distances and contact shadows on a partial bake."""
    if len(plant) <= 6:
        return False
    if not mapped_tree(plant[6]):
        return True
    source = city.trees.by_id.get(plant[6]) or city.nodes.by_id.get(plant[6])
    return not blocks_trunk(city, source.g if source else sh.Point(plant[0], plant[2]))


def blocks_plant(material, plant, city=None):
    if len(plant) > 6 and mapped_tree(plant[6]):
        # A full bake already checked the original point. Packed QA has no survey shapes.
        return city is not None and not keep_tree(city, plant)
    return material in PAVED_PLANT_EXCLUDED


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
