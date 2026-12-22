"""Offline directed SpåraKOFF reconstruction. See docs/surveys.md."""
import gzip
import heapq
import itertools
import json
import math
from pathlib import Path
import sys

import numpy as np
import osmium
from pyproj import Transformer
from shapely import LineString, Point

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / 'compiler/sources/rails'))
from match import Graph, chainage
from extract import digest, PBF, LINES

RAILS = PBF.parents[1] / 'rails'
OUT = RAILS.parent / 'pubirata'
NORTH = ROOT
HOME = (688888649, 3, 7)
# Directed way gates, in the order of the published summer itinerary.
SOUTH = [339720215, 344803022, 690426311, 32653670, 691205421,
         377851943, 731580349, 694280994, 377851051, 691217192, 35064851, 17000454]


def read(path):
    with (gzip.open if path.suffix == '.rc' else open)(path) as stream:
        return json.load(stream)


def angle(a, b, c):
    x, y = b[0]-a[0], b[1]-a[1]
    u, v = c[0]-b[0], c[1]-b[1]
    return abs(math.degrees(math.atan2(x*v-y*u, x*u+y*v)))


def travel(graph, start, end, yard=False):
    """Shortest forward walk between two required directed edges."""
    serial = itertools.count()
    queue = [(0, next(serial), start)]
    parent = {start: None}
    cost = {start: 0}
    while queue:
        d, _, edge = heapq.heappop(queue)
        if edge == end:
            path = []
            while edge != start:
                path.append(edge)
                edge = parent[edge]
            return path[::-1]
        if d > cost[edge]:
            continue
        a, b, _ = edge
        for c, way, length in graph.adj[b]:
            tags = graph.tags[way]
            if tags.get('oneway') != 'yes' or tags['railway'] != 'tram':
                continue
            if tags.get('service') and not yard:
                continue
            if angle(graph.xy[a], graph.xy[b], graph.xy[c]) > 45:
                continue
            nxt = b, c, way
            if d+length < cost.get(nxt, math.inf):
                cost[nxt] = d+length
                parent[nxt] = edge
                heapq.heappush(queue, (d+length, next(serial), nxt))
    raise ValueError(f'No forward path from {start} to {end}')


def loop(graph, ways, gates, yard=False):
    def first(key):
        a = ways[key]['nodes'][0]
        return next((a,b,k) for b,k,_ in graph.adj[a] if k == key)
    home = (HOME, (688888649, 3, 8), 688888649)
    path = [home]
    for gate in [*map(first, gates), home]:
        path.extend(travel(graph, path[-1], gate, yard))
    return path[:-1]


def relation():
    for obj in osmium.FileProcessor(str(PBF)).with_filter(
            osmium.filter.EntityFilter(osmium.osm.RELATION)):
        if obj.id == 335178:
            members = [m.ref for m in obj.members if m.type == 'w']
            stops = [m.ref for m in obj.members if m.type == 'n']
            stamp = obj.timestamp.isoformat()
            break
    else:
        raise ValueError('Missing PUB relation')
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    platforms = {}
    for n in osmium.FileProcessor(str(PBF)).with_filter(osmium.filter.IdFilter(stops)):
        if n.is_node():
            x, y = project.transform(n.location.lon, n.location.lat)
            platforms[n.id] = dict(id=f'n{n.id}', code=n.tags.get('ref', ''), platform='',
                                   name=n.tags['name'], name_sv=n.tags['name:sv'],
                                   x=round(x, 3), y=round(y, 3))
    return stamp, members, [platforms[n] for n in stops]


def intervals(mask, s):
    edges = np.flatnonzero(np.diff(np.r_[False, mask, False]))
    return s[edges].round(2).reshape(-1, 2).tolist()


def northbound():
    import shapely as sh
    city = NORTH / 'web/city'
    if not (city/'city.json').exists():
        return None
    meta = read(city/'city.json')
    paths = read(city/'paths.rc')['routes']
    segments = []
    def add(rows):
        xyz = np.asarray(rows)[:, :3]
        segments.append(np.stack([xyz[:-1], xyz[1:]], axis=1))
    for route in paths.values():
        add(route['points'])
    for cell in meta['cells']:
        for _, rows in read(city/f'tiles/{cell}.rc')['rails']:
            add(rows)
    lines = np.concatenate(segments)
    return meta, list(paths), lines, sh.STRtree(sh.linestrings(lines[:, :, [0, 2]]))


def coverage(xy, survey, key):
    import shapely as sh
    import rasterio
    from scipy.ndimage import map_coordinates
    meta, keys, lines, tree = survey
    s = np.linspace(0, chainage(xy)[-1], math.ceil(chainage(xy)[-1])+1)
    en = sh.get_coordinates(sh.line_interpolate_point(LineString(xy), (s[1:]+s[:-1])/2))
    local = (en-meta['origin'])*[1,-1]
    cells = set(meta['cells'])
    loaded = np.array([f'{i}_{j}' in cells for i,j in np.floor(local/meta['tileSize']).astype(int)])
    a,b = lines[tree.nearest(sh.points(local))].transpose(1,0,2)
    v = (b-a)[:, [0,2]]
    delta = local-a[:, [0,2]]
    t = np.clip((delta*v).sum(1)/(v*v).sum(1), 0, 1)
    distance = np.linalg.norm(delta-v*t[:,None], axis=1)
    h = a[:,1]+t*(b[:,1]-a[:,1])
    good = loaded & (distance <= 1)
    terrain = NORTH/'.local/sources/north/helsinki/raw/terrain.tif'
    ground = np.full(len(h), np.nan)
    if terrain.exists():
        with rasterio.open(terrain) as src:
            if src.crs.to_epsg() != 3879:
                raise ValueError('Unexpected terrain CRS')
            col,row = ~src.transform * (en[:,0],en[:,1])
            grid = src.read(1,masked=True).astype('float32').filled(np.nan)
            ground = map_coordinates(grid,[row-.5,col-.5],order=1,cval=np.nan)
    def grade(heights):
        # Require the entire ~20 m window, including both endpoints.
        ok = np.isfinite(np.lib.stride_tricks.sliding_window_view(heights,21)).all(1)
        if not ok.any():
            return None
        values = abs(heights[20:]-heights[:-20])*100/(s[20]-s[0])
        i = np.argmax(np.where(ok,values,-1))
        return dict(maxPercent=round(float(values[i]),3), atM=round(float(s[i]+10),1),
                    p95Percent=round(float(np.percentile(values[ok],95)),3))
    np.savetxt(OUT/f'{key}.csv', np.column_stack([(s[1:]+s[:-1])/2,en,loaded,distance,
               np.where(good,h,np.nan),ground]),fmt='%.4f',delimiter=',',comments='',
               header='station,easting,northing,inCell,railDistance,railN2000,terrainN2000')
    def length(mask):
        return round(float(np.diff(s)[mask].sum()),1)
    return dict(paths=keys, cells=len(cells), missingCellM=length(~loaded),
                missingRailM=length(~good), missingRailIntervals=intervals(~good,s),
                maxDistanceM=round(float(distance.max()),2), railGrade=grade(np.where(good,h,np.nan)),
                missingTerrainM=length(~np.isfinite(ground)), terrainGrade=grade(ground))


def main():
    import shapely as sh
    from PIL import Image, ImageDraw
    OUT.mkdir(exist_ok=True, parents=True)
    net = read(RAILS/'network.json')
    diag = read(RAILS/'diagnostics.json')
    if not digest(PBF) == net['sha256'] == diag['osm_sha256'] or digest(LINES) != diag['hsl_sha256']:
        raise ValueError('Refresh rail extraction and matching')
    data = read(RAILS/'routes.json')
    hsl = read(LINES)
    if data['week'] != hsl['week'] or data['crs'] != 'EPSG:3879':
        raise ValueError('Check HSL snapshot')
    ways = {w['id']:w for w in net['ways']}
    graph = Graph(ways.values())
    stamp, members, stops = relation()
    home = stops[0]
    # Historical northern comparison. Ignore the obsolete Hämeentie members.
    north = [339720215,327275981,28543642,327275818,170954804,691217192,690446785,35064851,17000454]
    candidates = {'PUB-0': SOUTH, 'KALLIO-0': north, 'TOOLO-0': [378010027]}
    survey = northbound()
    audit = dict(osm_sha256=net['sha256'], hsl_sha256=diag['hsl_sha256'],
                 derived={name:digest(RAILS/name) for name in ('routes.json','walks.json','network.json')},
                 relationTimestamp=stamp, retired=sorted(set(members)-ways.keys()),
                 historicalPlatforms=stops, routes={})
    if survey:
        city = NORTH/'web/city'
        inputs = [city/'city.json', city/'paths.rc',
                  NORTH/'.local/sources/north/helsinki/raw/terrain.tif']
        audit['northboundInputs'] = {str(f.relative_to(NORTH)):digest(f)
                                     for f in inputs if f.exists()}
    edges = {}
    def node(n):
        return tuple(n) if isinstance(n,list) else n
    for name, walk in read(RAILS/'walks.json').items():
        for (a,_,_), (b,k,_) in itertools.pairwise(walk):
            edges.setdefault((node(a),node(b),k),set()).add(name)
    corridors = [sh.STRtree([LineString(r['points']) for r in src['routes'].values()])
                 for src in (hsl,data)]
    routes, walks = {}, {}
    for key,gates in candidates.items():
        path = loop(graph,ways,gates)
        walk = [(HOME,None,0)]+[(b,k,i) for i,(_,b,k) in enumerate(path,1)]
        xy = np.array([graph.xy[a] for a,_,_ in walk])
        s = chainage(xy)
        if len(set(path)) != len(path) or not np.array_equal(xy[0],xy[-1]):
            raise ValueError('Repeated directed edge or open loop')
        length = round(float(s[-1]),3)
        visits = [dict(home,s=d,offset=round(math.dist(xy[0],[home['x'],home['y']]),3))
                  for d in (0,length)] if key != 'TOOLO-0' else []
        purpose = {'PUB-0':'summer candidate', 'KALLIO-0':'historical comparison',
                   'TOOLO-0':'depot approach hypothesis'}[key]
        routes[key] = dict(purpose=purpose,line=key[:-2],route_id=key[:-2],direction=0,shape_id=key,
                           headsign=home['name'],headsign_sv=home['name_sv'],color=None,
                           length=length,points=xy.tolist(),stops=visits,fallback=False,spikes_removed=0)
        walks[key] = walk
        mask = np.array([e not in edges for e in path])
        samples = sh.points((xy[1:]+xy[:-1])/2)
        report = dict(length=length, maxTurn=round(max(angle(graph.xy[a],graph.xy[b],graph.xy[c])
                      for (a,b,_),(_,c,_) in zip(path,path[1:]+path[:1])),3),
                      outsideWalkM=round(float(np.diff(s)[mask].sum()),2),
                      outsideWalkIntervals=intervals(mask,s),
                      outsideWays=sorted({e[2] for e in path if e not in edges}),
                      ways=[k for k,_ in itertools.groupby(e[2] for e in path)],
                      variants=sorted(set().union(*(edges.get(e,set()) for e in path))),
                      relationWays=len(set(members)&{e[2] for e in path}))
        for label,tree in zip(('gtfs','matched'),corridors):
            distances = sh.distance(samples,tree.geometries[tree.nearest(samples)])
            report[label+'Over5m'] = round(float(np.diff(s)[distances>5].sum()),2)
        report['northbound'] = coverage(xy,survey,key) if survey else None
        audit['routes'][key] = report
        print(key, length, report['outsideWalkM'], report['northbound'])
        image = Image.new('RGB',(960,1180),'white')
        draw = ImageDraw.Draw(image)
        def pixel(p):
            return (480+(p[0]-25496800)*.27,600-(p[1]-6673000)*.27)
        for w in ways.values():
            if w['tags']['railway']=='tram':
                draw.line(list(map(pixel,w['xy'])),fill='#cbd3da',width=2)
        for i,(a,b) in enumerate(itertools.pairwise(xy)):
            draw.line([pixel(a),pixel(b)],fill='#bc4019' if mask[i] else '#006971',width=4)
        for d in range(0,int(length),500):
            x,y = pixel(xy[np.searchsorted(s,d)])
            draw.ellipse((x-4,y-4,x+4,y+4),fill='black')
            draw.text((x+5,y),str(d),fill='black',font_size=14)
        draw.text((16,12),key+'   metres from Mikonkatu   /   orange = outside HSL walks',
                  fill='black',font_size=20)
        image.save(OUT/f'{key}.png')
    for file,obj in [('routes',dict(crs=data['crs'],timezone=data['timezone'],routes=routes)),
                     ('walks',walks),('audit',audit)]:
        (OUT/f'{file}.json').write_text(json.dumps(obj,ensure_ascii=False,allow_nan=False,indent=2))


if __name__ == '__main__':
    main()
