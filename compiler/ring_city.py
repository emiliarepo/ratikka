"""Add the two covered ends of each Ring Rail run to an isolated local city."""
import argparse
import gzip
import json
import shutil
from pathlib import Path

import numpy as np
import osmium
import shapely as sh

from compiler.sources.hsl.convert import PROJECT
from .geo import pack, xz
from . import rail_passages, rail_tunnels, ring_north, ring_access, ring_loop, ring_buildings
from .rata import height, regions
from .regional_rail import ground
from shapely.ops import substring

# The original station model includes only the five double-sided islands.
TRACK_11 = {688162493, 733305103}


def platform_roofs(islands, roofs):
    """Fit mapped open roofs only where a continuous platform supports the posts."""
    names = {f'w{ref}': name for (name, _), refs in ring_north.PLATFORMS.items() for ref in refs}
    groups = {}
    for deck in islands:
        name = next((names[i] for i in deck['ids'] if i in names), None)
        if name:
            groups.setdefault(name, []).append(deck)
    for name, decks in groups.items():
        if any('canopy' in d for d in decks):
            continue
        polygons = [sh.Polygon([(x, z) for x, _, z in d['points']]).buffer(0) for d in decks]
        platform = sh.union_all(polygons)
        sh.prepare(platform)
        available = list(zip(decks, polygons))
        for ref, roof in sorted(roofs.items(), key=lambda item: -item[1].area):
            if not available or not platform.intersects(roof):
                continue
            rect = sh.oriented_envelope(roof)
            if roof.area < .8*rect.area or platform.intersection(roof).area < .7*roof.area:
                continue
            a, b, c, d = np.array(rect.exterior.coords[:4])
            if np.linalg.norm(b-a) > np.linalg.norm(c-b):
                a, b, c, d = b, c, d, a
            start, end = (a+b)/2, (c+d)/2
            width = np.linalg.norm(a-b)
            if not (3 <= width <= 15 and np.linalg.norm(end-start) >= 24):
                continue
            if not platform.covers(sh.LineString([start, end]).buffer(.85, cap_style='flat')):
                continue
            deck, poly = max(available, key=lambda pair: pair[1].intersection(roof).area)
            if not poly.intersects(roof):
                continue
            # A straight roof on a curved platform would hang over the trains. It ends at the edge.
            middle, room = sh.LineString([start, end]), platform.buffer(.1)
            width = 2*next((w for w in np.arange(width/2, .85, -.05) if room.covers(middle.buffer(w, cap_style='flat'))), .85)
            if width < 3:
                continue
            y = float(np.median([v[1] for v in deck['points']]))
            deck['canopy'] = dict(id=f'w{ref}', name=name, width=round(width, 3),
                                  axis=[[round(x, 3), y, round(z, 3)] for x, z in (start, end)])
            available.remove((deck, poly))


def platform_ways(pbf, roofs=None):
    platforms, access = {}, {}

    class Platform(osmium.SimpleHandler):
        def way(self, way):
            if (roofs is not None and way.tags.get('building') == 'roof'
                    and way.is_closed() and len(way.nodes) >= 4 and way.id not in ring_buildings.WAYS):
                polygon = sh.Polygon(xz([PROJECT.transform(n.lon, n.lat) for n in way.nodes]))
                if polygon.is_valid and polygon.area >= 80:
                    roofs[way.id] = polygon
            if way.id in ring_access.WAYS or way.id in ring_buildings.LINES:
                coords = xz([PROJECT.transform(n.lon, n.lat) for n in way.nodes])
                access[way.id] = (coords, int(way.tags.get('step_count', '0')))
            if way.id in TRACK_11 or way.id in ring_north.WAYS or way.id in ring_buildings.WAYS:
                coords = xz([PROJECT.transform(n.lon, n.lat) for n in way.nodes])
                platforms[way.id] = sh.Polygon(coords)

    Platform().apply_file(pbf, locations=True)
    return platforms, access


def platform_11(platforms):
    pieces = [platforms[ref] for ref in TRACK_11]
    shape = sh.union_all(pieces).intersection(regions())
    if len(pieces) != 2 or not isinstance(shape, sh.Polygon) or shape.is_empty:
        raise ValueError('Missing Pasila platform 11')
    x, z = np.array(shape.exterior.coords).T
    return dict(ids=[f'w{i}' for i in sorted(TRACK_11)],
                points=np.column_stack((x, height(x, z)+.528, z)).round(3).tolist())


def mapped_bridges(pbf, tracks):
    """The ways of these lines that the map puts on a bridge."""
    ways = {segment['way'] for track in tracks.values() for segment in track['segments']}
    return {way.id for way in osmium.FileProcessor(pbf, osmium.osm.WAY).with_filter(osmium.filter.KeyFilter('bridge'))
            if way.id in ways and way.tags['bridge'] != 'no'}


def corridor(line, track, yard, inbound, calls, viaducts):
    path = sh.LineString(track['points'])
    stations = track['stops'][calls]
    first, last = stations[0], stations[-1]
    segment = track['segments'][-1 if inbound else 0]
    road, = [t for t in yard['tracks'] if f"w{segment['way']}" in t['ids']]
    pad = yard['pads'][road['track']-1]
    berth = pad['bufferZ'] - pad['z']
    # Include the entire rock station even when service ends halfway through.
    pad_length = 135 if 'Malminkartano' in (first['name'], last['name']) else 42
    if 'Kivistö' in (first['name'], last['name']):
        pad_length = 335
    if 'Lentoasema' in (first['name'], last['name']):
        pad_length = 155
    start = first['s']-pad_length if inbound else 0
    end = path.length if inbound else last['s']+pad_length
    samples = np.linspace(start, end, int(np.ceil((end-start)/2))+1)
    x, z = sh.get_coordinates(sh.line_interpolate_point(path, samples)).T
    distances = np.r_[0, np.cumsum(np.linalg.norm(np.diff(track['points'], axis=0), axis=1))]
    limits = [s['speed'] for s in track['segments']]
    breaks = distances[[s['start'] for s in track['segments']]]
    speed = []
    for i in np.searchsorted(breaks, samples, side='right')-1:
        # Unposted links inherit the lower adjacent posted speed.
        speed.append(limits[i] or min(next(v for v in reversed(limits[:i]) if v),
                                      next(v for v in limits[i+1:] if v)))
    stops = []
    length = end-start
    for call in stations:
        terminal = call['name'] == 'Helsinki'
        if terminal:
            at = length-berth if inbound else berth
            side = -pad['side'] if inbound else pad['side']
        else:
            at = call['s']-start
            side = -1 if call['platform'] == '10' or call['name'] in ('Käpylä', 'Pohjois-Haaga', 'Kannelmäki', 'Malminkartano', 'Myyrmäki', 'Tikkurila') else 1
        p = path.interpolate(start+at)
        dx, dz = np.subtract(path.interpolate(start+at+1).coords[0], p.coords[0])
        stops.append(dict(call, s=round(at, 3), side=side, offset=3,
                          x=round(p.x-3*side*dz, 3), z=round(p.y+3*side*dx, 3),
                          platform=pad['ref'] if terminal else call['platform'],
                          name_sv={'Helsinki':'Helsingfors', 'Pasila':'Böle', 'Käpylä':'Kottby', 'Ilmala':'Ilmala',
                                   'Oulunkylä':'Åggelby', 'Huopalahti':'Hoplax',
                                   'Pohjois-Haaga':'Norra Haga', 'Kannelmäki':'Gamlas',
                                   'Pukinmäki':'Bocksbacka', 'Malmi':'Malm', 'Malminkartano':'Malmgård',
                                   'Myyrmäki':'Myrbacka', 'Tapanila':'Mosabacka',
                                   'Louhela':'Klippsta', 'Puistola':'Parkstad',
                                   'Tikkurila':'Dickursby', 'Martinlaakso':'Mårtensdal',
                                   'Hiekkaharju':'Sandkulla', 'Vantaankoski':'Vandaforsen',
                                   'Leinelä':'Lejle', 'Vehkala':'Veckal', 'Kivistö':'Kivistö',
                                   'Aviapolis':'Aviapolis', 'Lentoasema':'Flygplatsen'}[call['name']]))
    bridges = [(max(0, a-start), min(length, b-start)) for seg, a, b in
               zip(track['segments'], breaks, breaks[1:]) if seg['way'] in viaducts
               and start < b and end > a]
    return dict(bridges=bridges, line=line, vehicle='sm5', length=length, first=stops[0]['s'], last=stops[-1]['s'],
                destination=last['name'], destinationSV=stops[-1]['name_sv'], stops=stops,
                points=np.column_stack((x, height(x, z), z)).round(3).tolist(), speed=speed)


def fit_edge(islands, route):
    """Match the existing 1.8 m yard clearance over the full Sm5 door span."""
    stop = next(s for s in route['stops'] if s['name'] == 'Pasila')
    axis = sh.LineString(np.array(route['points'])[:, ::2])
    section = substring(axis, stop['s']-40, stop['s']+40).simplify(.01)
    side = stop['side']
    # Positive lateral distance is left in the compiler's XZ plane.
    edge = section.offset_curve(side*1.8)
    back = section.offset_curve(side*3.5)
    strip = sh.Polygon([*edge.coords, *reversed(back.coords)])
    island, = [i for i in islands if sh.Polygon(np.array(i['points'])[:, ::2]).intersects(strip)]
    merged = sh.Polygon(np.array(island['points'])[:, ::2]).union(strip)
    x, z = np.array(merged.exterior.coords).T
    island['points'] = np.column_stack((x, height(x, z)+.528, z)).round(3).tolist()


def build(base, output, data, pbf, north=False, outer=False, haaga=False, terrain=None, pairs=1):
    rock = pairs >= 2
    if rock and terrain is None:
        raise ValueError('Malminkartano requires --terrain')
    if output.exists():
        raise ValueError('Choose a new directory for the local city')
    def read(name):
        with gzip.open(base/name) as stream:
            return json.load(stream)
    paths, network, timetable, service = map(read, ['paths.rc', 'network.rc', 'timetable.rc', 'service.rc'])
    if any(d['week'] != data['week'] for d in (network, timetable, service)):
        raise ValueError('City and Ring Rail must share a service week')
    roofs = {}
    platforms, access = platform_ways(pbf, roofs)
    paths['rata']['islands'].append(platform_11(platforms))
    haaga = haaga or terrain is not None
    outer = outer or haaga
    north = north or outer
    count = 4 if outer else 3 if north else 2
    branches = []
    viaducts = mapped_bridges(pbf, data['routes'])
    for line, track in data['routes'].items():
        for inbound in (False, True):
            key = f'{line}-{int(inbound)}'
            size = 5 if haaga and (line == 'I') == inbound else count
            if pairs == 9:
                airport, = [i for i, stop in enumerate(track['stops']) if stop['name'] == 'Lentoasema']
                size = len(track['stops'])-airport if inbound else airport+1
            elif terrain is not None:
                size += min(pairs, 8 if (line == 'I') == inbound else 7)
            calls = slice(-size, None) if inbound else slice(size)
            route = corridor(line, track, paths['yard'], inbound, calls, viaducts)
            if north:
                branches.append(ring_north.extend(route, platforms, paths['rata']))
            route.pop('bridges')
            fit_edge(paths['rata']['islands'], route)
            paths['routes'][key] = route
    if north:
        ring_north.ilmala(platforms, paths['rata'])
    if rock:
        ring_north.rock_station(data['routes'], paths['rata'])
    if terrain is not None and pairs >= 5:
        ring_buildings.tikkurila(platforms, paths['rata'], access)
    if pairs >= 8:
        ring_north.kivisto(data['routes'], paths)
    if pairs == 9:
        for line in data['routes']:
            key = line+'-0'
            paths['routes'][key] = ring_loop.circuit(paths['routes'][key], paths['routes'].pop(line+'-1'))
        ring_loop.underground(paths, data['routes'])
    earth = list(rail_tunnels.covered(data['routes'], paths, ground(base))) if rock else []
    if pairs == 9:
        paths['rata']['tunnels'] = rail_tunnels.tunnels(earth, paths)
    passages = []
    if branches:
        # A track on a mapped bridge or over a tram tunnel already has its own way across.
        taken = [sh.Polygon(np.array(s['points'])[:, ::2]) for s in paths['rata']['spans']]
        taken += [sh.Polygon(d['outline']) for d in paths.get('crossings', ()) if d.get('lining')]
        passages = list(rail_passages.find(rail_passages.mapped(pbf), branches, ground(base), taken))
        paths.setdefault('crossings', []).extend(rail_passages.slabs(passages, branches))
        rail_passages.lift(paths.get('crossings', ()), branches)
    for line, track in data['routes'].items():
        for key in (line+'-0', line+'-1'):
            if key not in paths['routes']:
                continue
            route = paths['routes'][key]
            size = len(route['stops'])
            calls = slice(-size, None) if key.endswith('-1') else slice(size)
            shape = sh.LineString(np.array(route['points'])[:, ::2]).simplify(.5)
            network['routes'][key] = dict(line=line, shape=list(shape.coords), headsign=route['destination'],
                headsign_sv=route['destinationSV'],
                stops=[[s['code'], s['name'], s['x'], s['z'], s['name_sv']] for s in route['stops']])
            runs = [dict(r, arrivals=r['arrivals'][calls], departures=r['departures'][calls]) for r in track['runs']]
            timetable['routes'][key] = service['routes'][key] = runs
    links = ring_access.compile_access(access, paths['rata']) if outer else []
    if terrain is not None and pairs >= 3:
        ring_buildings.myyrmaki(platforms, paths['rata'], access)
    platform_roofs(paths['rata']['islands'], roofs)
    output.mkdir(parents=True)
    for name, obj in [('paths', paths), ('network', network), ('timetable', timetable), ('service', service)]:
        pack(output/f'{name}.rc', obj)
    for file in base.iterdir():
        if not (output/file.name).exists():
            copy = shutil.copytree if file.is_dir() else shutil.copyfile
            copy(file, output/file.name)
    if terrain is not None:
        from .ring_tiles import strip, extend_horizon
        strip(output, pbf.parents[1], terrain, branches)
    if branches:
        open_below = ring_north.lower_tracks(paths, branches)+[rail_passages.trench(row[1], row[2]) for row in passages]
        open_below += rail_passages.mouths(paths.get('crossings', ()))
        open_below += rail_passages.approaches(rail_passages.opened(pbf), paths.get('crossings', ()))
        ring_north.grade(output, branches, links, paths['rata']['spans'], open_below,
                         paths['rata'].get('tunnels', ()), [axis for axis, _ in earth])
    if terrain is not None:
        extend_horizon(output, json.loads((base/'city.json').read_text())['bounds'][1])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('base', 'output', 'ring', 'pbf'):
        parser.add_argument(name, type=Path)
    parser.add_argument('--north', action='store_true', help='include the local Ilmala and Käpylä survey')
    parser.add_argument('--outer', action='store_true', help='continue to Oulunkylä and Huopalahti')
    parser.add_argument('--haaga', action='store_true', help='also cover the western branch to Pohjois-Haaga')
    parser.add_argument('--terrain', type=Path, help='extend to Kannelmäki and Pukinmäki with local MML sheets')
    reach = parser.add_mutually_exclusive_group()
    reach.add_argument('--pairs', type=int, choices=range(1, 9), default=1, help='station pairs beyond Oulunkylä and Pohjois-Haaga')
    reach.add_argument('--rock', action='store_const', dest='pairs', const=2, help='continue to Malmi and Malminkartano')
    reach.add_argument('--vantaa', action='store_const', dest='pairs', const=3, help='continue to Myyrmäki and Tapanila')
    reach.add_argument('--loop', action='store_const', dest='pairs', const=9, help='join both circuits through the airport')
    args = parser.parse_args()
    build(args.base, args.output, json.loads(args.ring.read_text()), args.pbf, args.north, args.outer, args.haaga, args.terrain, args.pairs)
