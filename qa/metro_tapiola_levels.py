"""A vertical feasibility screen, not an installed metro profile or survey."""
import argparse
import hashlib
from itertools import product
import json
from pathlib import Path

import numpy as np
from pyproj import Transformer
import rasterio
from shapely import LineString, Point, Polygon

from compiler.metro import CACHE, ROOT, TRAIN, read_osm, require
from qa.metro_tapiola import TAPIOLA, berth
from qa.metro_tapiola_turnback import geometry

# 400 dpi crop x[2180,3200), y[1400,2100) from page 2 of the Espoo
# HKP 2018 PDF. Values below are crop Y pixels, including stroke
# thickness and a conservative reading error; not relative to sea level.
SECTION = {
    'upper': (12.8, (195,202)),
    'bus': (1., (308,314)),
    'mid': (7.8, (242,250)),
    'platform': (None, (546,553)),
    'rail': (None, (556,565)),
    'parkingLink': (None, (522,531)),
}
# The engineering longitudinal chart marks the central sag roughly 65%
# west-to-east. It is an older project-era drawing with no named datum.
APPROACH_SAG_FRACTION = (.63,.66)
APPROACH_SAG_RAIL = (-32.8,-31.2)
AALTO_RAIL = -16.5-TRAIN['floor']
TAPIOLA_FLOORS = (-25.,-24.,-23.)
MAX_GAME_GRADE = .032
APPROACH_BLENDS = (50.,60.)  # controlled checks, not as-built curves
POCKET_GRADE_LIMIT = .01  # test bound informed by design-era drainage, not observed
SWITCH_RAIL = (-26.5,-24.3)
N60_OFFSET = (0.,.247)


def bounds(values):
    values = np.asarray(list(values))
    return [round(float(f(values)),3) for f in (np.min,np.median,np.max)]


def section():
    curves = []
    top, bottom = SECTION['upper'], SECTION['bus']
    for a,b,off in product(top[1],bottom[1],N60_OFFSET):
        slope = (bottom[0]-top[0])/(b-a)
        curves.append((slope,top[0]-slope*a+off))
    result = {}
    for key in ('mid','platform','rail','parkingLink'):
        sampled = [m*y+c for (m,c),y in product(curves,SECTION[key][1])]
        result[key] = bounds(sampled)
    # The unrelated middle road/parking mark is an independent sanity
    # check, not the datum calibration. The crossing drawn from parking
    # remains a link height only, not positively identified with HSL L.
    require(result['mid'][0]-.2<SECTION['mid'][0]<result['mid'][2]+.2,'Tapiola section floor control')
    return result


def tap_leg(pbf, *, full_axes=False):
    a = json.loads((ROOT/'compiler/sources/metro/west.json').read_text())[0]
    spec = {'stations':[TAPIOLA,a],'tracks':[
        {'relations':[2390282],'ways':[207528201,559436179,207518504,207528203,207528202]},
        {'relations':[2390310],'ways':[390056616,390056617,390061009,390061011,559401421]},
    ]}
    _, _, ways = read_osm(pbf,spec)
    candidates = berth(ways,probe_terrain=False)
    for i, t in enumerate(spec['tracks']):
        full = LineString([p for w in t['ways'] for p in ways[w].coords])
        tap = full.project(Point(candidates['directions'][i]['centre']))
        aa = full.project(Polygon(ways[a['platforms'][i]]).centroid)
        length = abs(aa-tap)
        sample = tap + np.sign(aa-tap)*np.linspace(0,length,int(np.ceil(length))+1)
        positions = [full.interpolate(s).coords[0] for s in sample]
        yield (full if full_axes else (float(length),np.array(positions)))


def surface_height(terrain,points):
    require(terrain.crs and terrain.crs.to_epsg() in (3067,3879),'Tapiola DEM projection')
    xy = np.column_stack((25497000+points[:,0],6673000-points[:,1]))
    if terrain.crs.to_epsg() != 3879:
        transform = Transformer.from_crs(3879,terrain.crs,always_xy=True)
        xy = np.column_stack(transform.transform(*xy.T))
    levels = np.ma.stack(list(terrain.sample(xy, masked=True))).ravel()
    require(not np.any(levels.mask) and np.all(np.isfinite(levels.data))
            and np.all(levels.data>-100),'Tapiola terrain coverage')
    return levels.data


def train_width(points):
    tangent = np.gradient(points,axis=0)
    normal = tangent[:,::-1]*[1,-1]/np.linalg.norm(tangent,axis=1)[:,None]
    return np.vstack([points+k*normal for k in (-TRAIN['width']/2,0,TRAIN['width']/2)])


def inspect(pbf,city,pocket):
    require(city.crs.to_epsg() == 3879 and city.res == (1,1) and pocket.crs.to_epsg() == 3067,
            'Tapiola independent terrain products')
    levels = section()
    approach = []
    for length, pos in tap_leg(pbf):
        terrain = surface_height(city,train_width(pos))
        floor_opts = {}
        # 90 m level platforms, two different ways of approaching a sag.
        # Cubic is current compiler's generic interpolation. A trapezoid
        # of grade with 50–60 m blend in and out can preserve level berths and
        # avoid an abrupt transition while staying within the game cap.
        for floor in TAPIOLA_FLOORS:
            cap, cubic = {b:[] for b in APPROACH_BLENDS}, []
            for sagf,z in product(APPROACH_SAG_FRACTION,APPROACH_SAG_RAIL):
                ranges = ((length*sagf-45,abs(z-(floor-TRAIN['floor']))),
                          (length*(1-sagf)-45,abs(z-AALTO_RAIL)))
                for b in APPROACH_BLENDS:
                    cap[b].append(max(h/(d-b) for d,h in ranges))
                cubic.append(max(1.5*h/d for d,h in ranges))
            floor_opts[str(floor)] = dict(
                smoothBlend=[dict(metres=b,peakPermille=bounds(np.array(cap[b])*1000),
                                  fitsWholeEnvelope=bool(max(cap[b])<MAX_GAME_GRADE)) for b in APPROACH_BLENDS],
                genericCubicPeakPermille=bounds(np.array(cubic)*1000))
        approach.append(dict(centreToCentre=round(length,3), minSurface=bounds(terrain)[0], candidates=floor_opts))

    plan = geometry(pbf)
    # Feasible common elevation at the shared fork under a candidate
    # maximum gradient. This is a geometric envelope, not a sampled rail
    # profile. Hypotheses include both named datum variances in section().
    a=plan['facts']
    allowed_from_w=POCKET_GRADE_LIMIT*(a['westForkFromBerth']-a['westSwitchFromBerth'])
    allowed_from_e=POCKET_GRADE_LIMIT*(a['eastForkFromBerth']-a['eastSwitchFromBerth'])
    max_disagreement=SWITCH_RAIL[1]-SWITCH_RAIL[0]
    common = [max(SWITCH_RAIL[1]-allowed_from_w,SWITCH_RAIL[1]-allowed_from_e),
              min(SWITCH_RAIL[0]+allowed_from_w,SWITCH_RAIL[0]+allowed_from_e)]
    require(common[0]<common[1] and max_disagreement < allowed_from_w+allowed_from_e,'Tapiola pocket candidate grades')
    # No imported rail elevation. Only verify the independent N2000 terrain
    # coverage around both whole train paths and an optimistic roof limit.
    samples = []
    for key in ('westApproach','eastApproach'):
        axis=LineString(plan[key])
        pos=np.array([axis.interpolate(s).coords[0] for s in np.linspace(0,axis.length,int(np.ceil(axis.length))+1)])
        samples.extend(surface_height(pocket,train_width(pos)))
    bound = max(SWITCH_RAIL[1],*common,max(TAPIOLA_FLOORS)-TRAIN['floor'])+.65
    return dict(status='private feasibility only; no source rail datum or imported 3D geometry',
                sectionPixelHypotheses=levels,statedVerticalDatum=False,
                approaches=approach, existingGameGradeLimitPermille=32,
                topology=dict(branchAllowanceMeters=[round(allowed_from_w,3),round(allowed_from_e,3)],
                              commonForkFeasibility=[round(q,3) for q in common],
                              n2000TerrainOverMoves=bounds(samples),
                              hypotheticalMinimumRoofCover=round(float(min(samples))-bound-TRAIN['height'],3)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pbf',type=Path,default=CACHE/'osm/Helsinki.osm.pbf')
    parser.add_argument('--terrain',type=Path,required=True,help='1 m EPSG:3879 raw city DEM')
    parser.add_argument('--pocket-terrain',type=Path,required=True,help='NLS L4131H EPSG:3067 full pocket DEM')
    args=parser.parse_args()
    digest=json.loads((ROOT/'compiler/sources/metro/central.json').read_text())['pbf']
    with args.pbf.open('rb') as pbf:
        require(hashlib.file_digest(pbf,'sha256').hexdigest()==digest,'pinned PBF')
    with rasterio.open(args.terrain) as city,rasterio.open(args.pocket_terrain) as pocket:
        print(json.dumps(inspect(args.pbf,city,pocket),indent=2))


if __name__ == '__main__':
    main()
