"""Extract Tapiola’s real turnback in plan view; never publish an invented height."""
import argparse
from datetime import date,timedelta
from zipfile import ZipFile
import hashlib
import json
from pathlib import Path

import numpy as np
import osmium as osm
from pyproj import Transformer
import shapely as sh
from shapely import LineString, Point, Polygon
from shapely.ops import substring

from compiler.metro import CACHE, ROOT, TRAIN, require
from qa.metro_tapiola import access_events, berth, source

WEST_MAIN = (390061011, 559401421)   # westbound, departing Tapiola
EAST_MAIN = (207528201, 559436179)   # eastbound, arriving at Tapiola
ENTRY, POCKET = 390061012, 390061013
WEST_SWITCH, FORK, EAST_SWITCH, BUFFER = 3932104725, 3932104734, 3932104717, 3932104736
HALF = TRAIN['length']/2
MARGIN = 3.0
# A private simulation choice, not a real stopping-marker location.
TURN_PAST_FORK = 65.
WEST_WAIT, EAST_WAIT, EAST_RELEASE = 262., 140., 185.
GEOMETRY_VERSION = 1



def pose(s,axis):
    # Both cuts are inside straight berths. Extend the tangent by at most
    # one train half-length so the car behind the cut remains measurable.
    if 0 <= s <= axis.length:
        return np.array(axis.interpolate(s).coords[0])
    low = s < 0
    a,b = (axis.coords[0],axis.coords[1]) if low else (axis.coords[-1],axis.coords[-2])
    outward = np.subtract(a,b)
    return a+outward/np.linalg.norm(outward)*(abs(s) if low else s-axis.length)


def articulated(axis,s):
    parts = []
    car = 11.055
    for offset in (-.375,-.125,.125,.375):
        centre = s+offset*TRAIN['length']
        a,b = [pose(centre+q,axis) for q in (-7.85,7.85)]
        tangent = b-a
        tangent /= np.linalg.norm(tangent)
        normal = tangent[::-1]*[1,-1]
        parts.append(Polygon([(a+b)/2+u*tangent+v*normal
                    for u,v in [(-car,-1.6),(-car,1.6),(car,1.6),(car,-1.6)]]))
    return sh.union_all(parts)


def envelope(west,east,west_wait=WEST_WAIT,east_release=EAST_RELEASE):
    def sweep(axis,lo,hi):
        return np.array([articulated(axis,s) for s in np.linspace(lo,hi,int(np.ceil(hi-lo))+1)],dtype=object)
    incoming = sweep(west,0,west_wait)
    outgoing = sweep(east,0,east.length)
    entry_clearance = sh.distance(incoming[:,None],outgoing[None,:]).min()
    across_fork = sweep(west,west_wait,west.length)
    clear_return = sweep(east,east_release,east.length)
    after_release = sh.distance(across_fork[:,None],clear_return[None,:]).min()
    return float(entry_clearance),float(after_release)


def geometry(pbf, *, west_wait=WEST_WAIT, east_release=EAST_RELEASE):
    required = {*WEST_MAIN, *EAST_MAIN, ENTRY, POCKET}
    refs, tags, relations = {}, {}, {}
    relation_ids = {2390282,2390310,2390349,2390370}
    for obj in osm.FileProcessor(pbf,osm.osm.WAY|osm.osm.RELATION).with_filter(osm.filter.IdFilter(required|relation_ids)):
        if isinstance(obj,osm.osm.Relation):
            relations[obj.id] = {m.ref for m in obj.members if m.type == 'w' and not m.role}
        else:
            refs[obj.id] = [n.ref for n in obj.nodes]
            tags[obj.id] = dict(obj.tags)
    require(set(refs) == required and all(t['railway']=='subway' and t['tunnel']=='yes' for t in tags.values()),
            'pinned Tapiola subway geometry')
    require(all(tags[w].get('service')=='spur' for w in (ENTRY,POCKET)), 'Tapiola spur classification')
    require(WEST_MAIN[-1] in relations[2390310] and EAST_MAIN[0] in relations[2390282]
            and WEST_MAIN[-1] not in relations[2390370] and EAST_MAIN[0] not in relations[2390349]
            and all(not ({ENTRY,POCKET} & r) for r in relations.values()), 'Tapiola route roles')
    nodes = set().union(*refs.values())
    proj = Transformer.from_crs(4326,3879,always_xy=True)
    locs = {}
    for n in osm.FileProcessor(pbf,osm.osm.NODE).with_filter(osm.filter.IdFilter(nodes)):
        x,y = proj.transform(n.lon,n.lat)
        locs[n.id] = (x-25497000,6673000-y)

    def connected(path):
        ns = []
        for w in path:
            way = refs[w]
            require(not ns or ns[-1]==way[0], 'Tapiola main direction')
            ns += way[1:] if ns else way
        return LineString([locs[n] for n in ns])

    west, east = connected(WEST_MAIN), connected(EAST_MAIN)
    require(refs[ENTRY][0]==WEST_SWITCH and refs[ENTRY][-1]==FORK and refs[POCKET][0]==BUFFER
            and refs[POCKET][-1]==EAST_SWITCH and FORK in refs[POCKET]
            and WEST_SWITCH in refs[WEST_MAIN[-1]] and EAST_SWITCH in refs[EAST_MAIN[0]], 'Tapiola turnout topology')

    _, _, ways = source(pbf)
    # Access is blocked independently. Only the provisional centre of
    # each 90 m berth is used as the timing reference, not a station model.
    centres = berth(ways, probe_terrain=False)['directions']
    w_berth = west.project(Point(centres[1]['centre']))
    e_berth = east.project(Point(centres[0]['centre']))
    w_switch = west.project(Point(locs[WEST_SWITCH]))
    e_switch = east.project(Point(locs[EAST_SWITCH]))
    require(w_berth < w_switch and e_switch < e_berth, 'Tapiola turn west of platforms')

    pocket = connected((POCKET,))
    fork_at = pocket.project(Point(locs[FORK]))
    reversal_at = fork_at - TURN_PAST_FORK
    require(HALF+MARGIN < reversal_at < fork_at-HALF-MARGIN,'whole train inside Tapiola pocket')
    reversal = pocket.interpolate(reversal_at)
    inbound_spur = connected((ENTRY,))
    go = LineString([*substring(west,w_berth,w_switch).coords, *list(inbound_spur.coords)[1:],
                     *list(substring(pocket,fork_at,reversal_at).coords)[1:]])
    come = LineString([*substring(pocket,reversal_at,pocket.length).coords,
                       *list(substring(east,e_switch,e_berth).coords)[1:]])
    require(go.is_simple and come.is_simple and go.length > 400 and come.length > 400,'Tapiola path continuity')
    require(min(west.distance(reversal),east.distance(reversal))>TRAIN['width']+MARGIN,'Tapiola pocket clear of mains')

    # Use a conservative plan-distance strip, not a surveyed fouling mark or
    # physical signal location. Extend each strip by half a car and margin
    # to account for the whole train centre, even while one cab is on the spur.
    def extents(path, main):
        split = path.intersection(main.buffer(TRAIN['width']+MARGIN))
        pieces = list(split.geoms) if hasattr(split,'geoms') else [split]
        positions = [path.project(Point(q)) for part in pieces if part.geom_type=='LineString'
                     for q in (part.coords[0],part.coords[-1])]
        require(bool(positions),'Tapiola conflict strip')
        return [round(max(0,min(positions)-HALF-MARGIN),3),
                round(min(path.length,max(positions)+HALF+MARGIN),3)]
    def packed(path):
        return np.array(path.coords).round(5).tolist()

    west_zone,east_zone = extents(go,west),extents(come,east)
    require(west_zone[1]<west_wait<go.length-TURN_PAST_FORK-HALF-MARGIN
            and TURN_PAST_FORK+HALF+MARGIN<EAST_WAIT<east_zone[0]<east_release,
            'Tapiola whole-train staging')
    wait_gap,release_gap = envelope(go,come,west_wait,east_release)
    require(wait_gap>=3.2 and release_gap>=3.5,'Tapiola articulated envelopes')
    return dict(schema=GEOMETRY_VERSION,status='plan-only-unverified-height-no-public-access',
                coordinates='local EPSG:3879 x east, z south; no y values',
                westApproach=packed(go), eastApproach=packed(come),
                reverse=np.array(reversal.coords[0]).round(5).tolist(),
                westMainConflict=west_zone, eastMainConflict=east_zone,
                holding=dict(west=west_wait,east=EAST_WAIT,eastRelease=east_release),
                clearance=dict(entryAgainstEntireEast=round(wait_gap,3),reverseAfterEastRelease=round(release_gap,3)),
                facts=dict(westSwitchFromBerth=round(w_switch-w_berth,3),
                           eastSwitchFromBerth=round(e_berth-e_switch,3),
                           westForkFromBerth=round(w_switch-w_berth+inbound_spur.length,3),
                           eastForkFromBerth=round(e_berth-e_switch+pocket.length-fork_at,3),
                           westMove=round(go.length,3),eastMove=round(come.length,3),
                           behindFork=round(TURN_PAST_FORK-HALF,3),
                           aheadOfBuffer=round(reversal_at-HALF,3)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pbf',type=Path,default=CACHE/'osm/Helsinki.osm.pbf')
    parser.add_argument('--gtfs',type=Path,default=CACHE/'hsl/hsl.zip')
    args = parser.parse_args()
    pin = json.loads((ROOT/'compiler/sources/metro/central.json').read_text())
    for name in ('pbf','gtfs'):
        with getattr(args,name).open('rb') as file:
            require(hashlib.file_digest(file,'sha256').hexdigest()==pin[name],'pinned '+name)
    facts = geometry(args.pbf)
    monday = date.fromisoformat(pin['week'])
    with ZipFile(args.gtfs) as feed:
        facts['events'] = sorted(access_events(feed,[(monday+timedelta(days=i)).isoformat() for i in range(7)]),
                                 key=lambda e:(e['arrive'],e['id']))
    print(json.dumps(facts,indent=2))


if __name__ == '__main__':
    main()
