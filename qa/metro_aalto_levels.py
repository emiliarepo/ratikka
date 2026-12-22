"""Cross-check ALA’s unlabeled vertical datum against independent public geometry."""
import argparse
import hashlib
import json
from pathlib import Path
from math import atan, degrees, radians, tan

import numpy as np
import rasterio
from shapely import LineString, Point, Polygon

from compiler.metro import CACHE, ROOT, TRAIN, read_osm, require

# Public ALA architect section/axon. The published sheet has no named datum.
DESIGN = {'A hall': -.5, 'platform': -16.5, 'B hall': 8.5, 'B hallway': -12}
OLD_PLATFORM = -20
ESPOO_N60_TO_N2000 = .247    # Espoo Finnoo 2015, section 3.2.1
A, B = 4050038154, 4104851062
A_UPPER, A_LOWER, B_UPPER, B_LOWER, B_LINK = 489547977, 489547971, 410197123, 489547964, 489547958


def inspect(pbf, terrain):
    require(terrain.crs and terrain.crs.to_epsg() == 3879 and terrain.res == (1,1), 'Aalto terrain projection/resolution')
    st = dict(fi='Aalto-yliopisto', sv='Aalto-universitetet', platforms=[559493967,489547965],
              access=[(A,A_UPPER),(A,A_LOWER),(B,B_UPPER),(B,B_LOWER),(B,B_LINK)])
    spec = dict(stations=[st], tracks=[
        dict(relations=[2390282], ways=[207528203,207528202]),
        dict(relations=[2390310], ways=[390056616,390056617]),
    ])
    _, xy, ways = read_osm(pbf, spec)

    def heights(positions):
        coords = [(25497000+x, 6673000-z) for x,z in positions]
        heights = np.ma.stack(list(terrain.sample(coords, masked=True))).ravel()
        require(not np.any(heights.mask) and np.all(np.isfinite(heights.data))
                and np.all(heights.data > -100), 'Aalto terrain controls')
        return heights.data

    def bounds(values):
        return [round(float(f(values)),3) for f in (np.min,np.median,np.max)]

    def angle(run, rise):
        return round(degrees(atan(rise/ways[run].length)),2)

    ground = heights([xy[A],xy[B]])
    # Sample the width of both rails through the design-length boarding platforms,
    # separate from the independent measured surface controls at the station doors.
    cover = []
    for track, platform in zip(spec['tracks'], st['platforms'], strict=True):
        axis = LineString([p for w in track['ways'] for p in ways[w].coords])
        centre_s = axis.project(Polygon(ways[platform]).centroid)
        offsets = centre_s+np.arange(-45,46)
        positions = np.array([axis.interpolate(s).coords[0] for s in offsets])
        tangent = np.gradient(positions,axis=0)
        across = tangent[:,::-1]*[1,-1]/np.linalg.norm(tangent,axis=1)[:,None]
        cover.extend(heights(np.vstack([positions+a*across for a in (-1.6,0,1.6)])))

    return dict(
        designElevations=DESIGN,
        datumProven=False,
        historicalPreviewPlatform=OLD_PLATFORM,
        n2000RawGround=dict(zip(('A door','B door'),ground.astype(float).round(3),strict=True)),
        bDoorResidualIfN2000=round(float(ground[1])-DESIGN['B hall'],3),
        bDoorResidualIfN60=round(float(ground[1])-DESIGN['B hall']-ESPOO_N60_TO_N2000,3),
        projectedWayLengths={str(w):round(ways[w].length,3) for w in (A_UPPER,A_LOWER,B_UPPER,B_LOWER,B_LINK)},
        aLowerAngleFromDesign=angle(A_LOWER,DESIGN['A hall']-DESIGN['platform']),
        aLowerAngleFromOldPack=angle(A_LOWER,DESIGN['A hall']-OLD_PLATFORM),
        aLowerAt30DesignExtra=round((DESIGN['A hall']-DESIGN['platform'])/tan(radians(30))-ways[A_LOWER].length,3),
        aLowerAt30OldExtra=round((DESIGN['A hall']-OLD_PLATFORM)/tan(radians(30))-ways[A_LOWER].length,3),
        bUpperAngleFromDesign=angle(B_UPPER,DESIGN['B hall']-DESIGN['B hallway']),
        bLowerAngleFromDesign=angle(B_LOWER,DESIGN['B hallway']-DESIGN['platform']),
        groundOverBerthsMinMedianMax=bounds(cover),
        platformDepthDesignMinMedianMax=bounds(np.array(cover)-DESIGN['platform']),
        platformDepthOldMinMedianMax=bounds(np.array(cover)-OLD_PLATFORM),
        roofClearanceMinAtWorstPlusHalfMetre=round(float(min(cover))-(DESIGN['platform']+.5-TRAIN['floor']+TRAIN['height']),3))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pbf', type=Path, default=CACHE/'osm/Helsinki.osm.pbf')
    parser.add_argument('--terrain', type=Path, required=True, help='verified 1 m EPSG:3879 N2000 terrain TIFF')
    args = parser.parse_args()
    digest = json.loads((ROOT/'compiler/sources/metro/central.json').read_text())['pbf']
    with args.pbf.open('rb') as file:
        require(hashlib.file_digest(file,'sha256').hexdigest() == digest, 'pinned PBF')
    with rasterio.open(args.terrain) as elevation:
        print(json.dumps(inspect(args.pbf,elevation),indent=2))


if __name__ == '__main__':
    main()
