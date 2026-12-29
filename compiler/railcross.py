"""Resolve line 12 crossing strips before rasterising the shared city ground."""
import json
from pathlib import Path

import numpy as np
import shapely as sh

from . import paving
from .geo import Feature, Layer, parts, area_only, xz
from .layout import (ASPHALT_CYCLE, ASPHALT_WALK, CYCLE, GRASS, ROAD, ROAD_WIDTH,
                     main_surface, width)


BED_RADIUS = 1.47  # From the track centre to the outer edge of the tram bed.


def at_grade(f):
    return main_surface(f) and all(f.get(k,'0')=='0' for k in ('layer','level'))


def transverse(a,b,p):
    """Reject tangencies and streets running along the tracks."""
    def direction(line):
        s=line.project(p)
        d=np.asarray(line.interpolate(min(line.length,s+1)).coords[0])-np.asarray(
            line.interpolate(max(0,s-1)).coords[0])
        return d/max(np.linalg.norm(d),1e-8)
    return abs(direction(a) @ direction(b)) < .87


def cycle_finish(city,way,strip):
    # A coloured continuation needs matching municipal approaches at BOTH
    # ends of this way's passage through the strip. A bicycle tag isn't paint.
    for segment in parts(way.g.intersection(strip.g)):
        if segment.geom_type!='LineString':
            continue
        if all(any(f.get('material')==CYCLE and f.g.intersects(way.g)
                   for f in city.streets.near(sh.Point(end),.3))
               for end in (segment.coords[0],segment.coords[-1])):
            return CYCLE
    return ASPHALT_CYCLE


def paver_remnant(city,bed,tracks,ways,roads):
    """Clip paved connections, keeping long runs of surveyed grass pavers."""
    cuts=[w.g.buffer(width(w,w.get('highway'))/2,quad_segs=3) for w in roads]
    for w in ways:
        if w in roads:
            continue
        if w.g.intersection(bed.g).intersects(city.mainline):
            cuts.append(w.g.buffer(width(w,w.get('highway'))/2,quad_segs=3))
    if not cuts:
        return bed
    # Preserve the paved material beneath boarding islands and access ramps.
    if hasattr(city,'platforms'):
        cuts.extend(p.g.buffer(.15) for p in city.platforms.near(bed.g,.15))
    pieces=[]
    for g in parts(area_only(bed.g.difference(sh.union_all(cuts)))):
        if g.area>=4 and any(t.g.intersection(g).length>=3 for t in tracks):
            pieces.append(g)
    if not pieces:
        return None
    return Feature(bed.id+'-pavers',sh.union_all(pieces),dict(bed.p,priority=14.5))


def surveyed_bed(city, track, footprint, radius):
    """Keep fallback ballast off surveyed grass paving and its continuous verge."""
    from shapely.ops import substring
    clipped=[]
    for bed in city.grass_beds.near(footprint):
        clipped.append(bed.g)
        name=bed.get('alueen_nimi')
        if not name or bed.get('materiaali')!='Nurmikivi' or not at_grade(track):
            continue
        if track.g.intersection(bed.g).length < 2*radius:
            continue
        # A registered kerb can separate the two surveys by one ground texel.
        joint=1/3
        for field in city.streets.near(bed.g,joint):
            if (field.get('alueen_nimi')!=name or field.get('material')!=GRASS
                    or field.get('alatyyppi') not in ('Niityt','Nurmikko','Katuvihreä')
                    or not field.g.intersects(footprint) or not at_grade(field)):
                continue
            rim=sh.line_merge(bed.g.boundary.intersection(field.g.buffer(joint)))
            for edge in sh.get_parts(rim):
                if edge.length>=4*radius:
                    # Discard both end caps of the kerb tolerance. Wrapping a
                    # corner would otherwise extend the bed past its survey.
                    shared=substring(edge,joint,edge.length-joint).simplify(.001)
                    clipped.append(field.g.intersection(shared.buffer(2*radius,cap_style='flat')))
    return paving.bed(footprint.difference(sh.union_all(clipped))) if clipped else footprint


def photographed_beds(tracks):
    """Grass reservations missing from the street inventory, between paved crossings."""
    source = Path(__file__).with_name('overrides')/'grass_beds.json'
    for row in json.loads(source.read_text()):
        shape = sh.Polygon(xz(row['outline']))
        if any(at_grade(t) and t.g.intersects(shape) for t in tracks.near(shape)):
            # Below mapped ways and municipal paving. Also clip the fallback track bed.
            yield Feature(row['id'], shape, dict(material=GRASS, priority=5))


def measured_beds(city, stretches):
    """Fill only the reviewed parts of both tracks, in metres along the source ways."""
    from shapely.ops import substring
    for row in stretches:
        if row['bed'] != 'grass':
            continue
        pair = []
        for name, start, end in row['tracks']:
            track = city.tracks.by_id.get(name)
            if (track is None or not at_grade(track) or track.get('service') or
                    track.get('railway') != 'light_rail' or not 0 <= start < end <= track.g.length):
                break
            pair.append(substring(track.g, start, end))
        if len(pair) != 2:
            continue
        # The two ways run in opposite directions. A changed alignment or
        # reversed way must never draw a strip diagonally across a street.
        a, b = pair
        if a.hausdorff_distance(b) > 4.5 or a.distance(b) < 2.7:
            continue
        middle = sh.Polygon([*a.coords, *b.coords])
        if not middle.is_valid:
            continue
        # Include the last half texel of the three-sample grid. The ballast
        # follows a simplified line and can otherwise leave a dotted fringe.
        bed = middle.union(sh.MultiLineString(pair).buffer(BED_RADIUS+1/6, cap_style='flat'))
        cuts = [f.g for layer in (city.streets, city.platforms, city.bridges, city.crossings)
                for f in layer.near(bed)]
        for w in city.ways.near(bed, 12):
            if w.get('highway') and at_grade(w):
                # An area already includes its width, especially at platforms.
                cuts.append(sh.Polygon(w.g) if w.get('area') == 'yes' and w.g.is_ring
                            else w.g.buffer(width(w, w.get('highway'))/2))
        shape = area_only(bed.difference(sh.union_all(cuts)))
        if not shape.is_empty:
            name, start, _ = row['tracks'][0]
            yield Feature(f'bed-{name}-{start}', shape, dict(material=GRASS, priority=5))


def resolve(city):
    """YLRE records both beds and independent crossings as Ajorata, muu."""
    from .tram_strip import resolve_reservations
    resolve_reservations(city)
    green=[]
    paths=[]
    for f in city.streets.near(city.mainline):
        if f.get('alatyyppi')!='Ajorata, muu' or f.get('material')!=ROAD:
            continue
        tracks=[t for t in city.tracks.near(f.g) if not t.get('operating') and at_grade(t)]
        if not tracks:
            continue
        ways=[w for w in city.ways.near(f.g) if w.get('highway') and at_grade(w)
              and w.id not in city.land.obsolete and w.get('area')!='yes']
        roads=[w for w in ways if w.get('highway').removesuffix('_link') in ROAD_WIDTH
               and w.g.intersection(f.g).length>1]
        if f.get('materiaali')=='Nurmikivi':
            patch=paver_remnant(city,f,tracks,ways,roads)
            if patch is not None:
                patch.p.update(material=GRASS,road=False)
                green.append(patch)
                if patch is not f:
                    paths.append(patch)
            continue
        if f.get('materiaali')!='Asfalttibetoni':
            continue
        crossings=[w for w in ways if w.get('highway') in ('cycleway','footway')
                   and any(p.geom_type=='Point' and f.g.covers(p) and transverse(t.g,w.g,p)
                           for t in tracks for p in parts(t.g.intersection(w.g)))]
        for w in crossings:
            kind=w.get('highway')
            # A surveyed standalone strip supplies its own width. On a shared
            # junction constrain the inferred path to the mapped way's width.
            g=f.g
            if roads or len(crossings)>1:
                g=g.intersection(w.g.buffer(width(w,kind)/2))
                # Avoid isolated patches in the middle of continuous asphalt.
                if not any(a.get('paatyyppi')=='Kevyt liikenne' for a in city.streets.near(g,.3)):
                    continue
            mat=cycle_finish(city,w,f) if kind=='cycleway' else ASPHALT_WALK
            paths.append(Feature(f'{f.id}-{w.id}',g,dict(material=mat,priority=15,path=True)))
    source = Path(__file__).with_name('overrides')/'track_beds.json'
    for bed in (*photographed_beds(city.tracks), *measured_beds(city, json.loads(source.read_text()))):
        green.append(bed)
        paths.append(bed)
    city.grass_beds=Layer(green)
    city.counts['grass_beds']=len(green)
    city.counts['rail_crossing_strips']=sum(bool(p.get('path')) for p in paths)
    city.counts['split_grass_beds']=sum(p.id.endswith('-pavers') for p in green)
    return paths
