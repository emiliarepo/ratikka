"""Directed OSM lane graph. Run from repository root before compile.mjs."""
from collections import Counter, defaultdict
from hashlib import sha256
from itertools import zip_longest
import json
from math import atan2, cos, sin, dist
from pathlib import Path
import sys

import osmium
from pyproj import Transformer
from shapely import LineString

ROOT = str(Path(__file__).resolve().parents[3])
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)
from compiler.sources.hri.volumes import calibrate_edge_demand

PBF = Path('.local/sources/osm/Helsinki.osm.pbf')
OUT = Path('.local/traffic')
HRI_VOLUMES = Path('.local/sources/hri/volumes')
# Bounded ambient demand range keeps busy arterials lively and side streets calm
# without exceeding junction capacity or causing gridlock.
DEMAND_MIN, DEMAND_MAX = 0.55, 1.35
ROADS = set('primary secondary tertiary primary_link secondary_link tertiary_link unclassified residential living_street'.split())
ALLOW = {'yes', 'permissive', 'designated', 'official'}
MODES = {'car': ['motorcar', 'motor_vehicle', 'vehicle', 'access'],
         'bus': ['bus', 'psv', 'motor_vehicle', 'vehicle', 'access'],
         'cycle': ['bicycle', 'vehicle', 'access']}


MAIN = {c+link for c in ('motorway', 'trunk', 'primary', 'secondary') for link in ('', '_link')}
STREET = {'tertiary', 'tertiary_link', 'unclassified', 'residential', 'living_street'}
ONEWAY, BRIDGE, RING = 1, 2, 4


def first(t, keys, default=None):
    return next((t[k] for k in keys if k in t), default)


def lanes(t, mode):
    h = t.get('highway')
    bike = mode == 'cycle'
    if (t.get('area') == 'yes' or t.get('tunnel', 'no') != 'no' or
            t.get('construction', 'no') != 'no' or t.get('railway') in ('rail', 'light_rail') or
            any(k + ':conditional' in t for k in MODES[mode])):
        return
    if h not in ROADS:
        if bike:
            if h != 'cycleway' and not (h in ('path', 'footway') and t.get('bicycle') in ALLOW):
                return
        elif mode != 'bus' or h != 'busway':
            return
    if bike and any(t.get(key) in ('separate', 'track', 'opposite_track')
                    for key in ('cycleway', 'cycleway:both', 'cycleway:right', 'cycleway:left')):
        return
    if mode == 'bus' and h in ('residential', 'living_street') and not t.get('bus') in ALLOW:
        return
    if first(t, MODES[mode], 'yes') not in ALLOW:
        return
    default = 'yes' if t.get('junction') in ('roundabout', 'circular') else 'no'
    one = first(t, ['oneway:'+k for k in MODES[mode]] + ['oneway'], default)
    for sign, suffix in [(1, ':forward'), (-1, ':backward')]:
        if one not in ('no', '0', 'false') and one not in (('yes','1','true') if sign==1 else ('-1',)):
            continue
        if first(t, [k+suffix for k in MODES[mode]], 'yes') not in ALLOW:
            continue
        single = t.get('oneway', default) in ('yes','1','true','-1')
        total = t.get('lanes', '')
        total = int(total) if total.isdigit() else 1 if single else 2
        n = t.get('lanes'+suffix, '')
        n = int(n) if n.isdigit() else total if single else max(1, total//2)
        def tags(key):
            return first(t, [key+':lanes'+suffix]+([key+':lanes'] if single else []), '').split('|')
        turns = tags('turn')
        bus = tags('bus')
        if not any(bus):
            bus = tags('psv')
        # One representative lane per direction. Prefer a through lane, then rightmost.
        candidates = []
        for i in range(n):
            if mode != 'bus' and i < len(bus) and bus[i] == 'designated':
                continue
            if any(i < len(tags(k)) and tags(k)[i] in ('private','no') for k in MODES[mode]):
                continue
            turn = turns[i].split(';') if i < len(turns) else ['']
            through = any(v in ('','none','through') for v in turn)
            candidates.append((through, i, turn))
        if not candidates:
            continue
        _, i, turn = max(candidates)
        offset = (i+.5-(n/2 if single else 0))*3.05
        if bike:
            if h not in ROADS:
                offset = 0 if single else .55
            elif single and (sign==-1) != (t.get('oneway')=='-1'):
                # Do not place contraflow cycles through the middle of cars.
                # A separately mapped cycleway can still carry them here.
                continue
            else:
                offset += .88
        speed = first(t, ['maxspeed'+suffix,'maxspeed'], '')
        speed = int(speed) if speed.isdigit() else 15 if h=='living_street' else 30
        if speed:
            yield sign, round(offset, 3), turn, round(min(speed/3.6, 4.8 if bike else 12), 2)


def through_lanes(t, suffix, single, total):
    """Lanes that carry cars straight on. Turning and bus lanes do not count."""
    n = t.get('lanes'+suffix, '')
    n = int(n) if n.isdigit() else total if single else max(1, total//2)

    def tags(key):
        return first(t, [key+':lanes'+suffix]+([key+':lanes'] if single else []), '').split('|')
    turns, bus = tags('turn'), [a or b for a, b in zip_longest(tags('bus'), tags('psv'), fillvalue='')]
    count = 0
    for i in range(n):
        if i < len(bus) and bus[i] == 'designated':
            continue
        if any(i < len(tags(k)) and tags(k)[i] in ('private', 'no') for k in MODES['car']):
            continue
        count += i >= len(turns) or any(v in ('', 'none', 'through') for v in turns[i].split(';'))
    # Some roads only give the number of bus lanes.
    if not any(bus):
        extra = first(t, ['lanes:'+k+s for k in ('psv', 'bus') for s in ([suffix, ''] if single else [suffix])], '')
        count -= int(extra) if extra.isdigit() else 0
    return max(1, count)


def road(t):
    """Class, flags, lanes each way and speed (0 when unknown) for the region's cars.

    The final value tells whether the line must be reversed to run with traffic.
    """
    h = t.get('highway')
    if (h not in MAIN | STREET or t.get('area') == 'yes' or t.get('tunnel', 'no') != 'no' or
            t.get('construction', 'no') != 'no' or any(k+':conditional' in t for k in MODES['car']) or
            first(t, MODES['car'], 'yes') not in ALLOW):
        return
    ring = t.get('junction') in ('roundabout', 'circular')
    one = first(t, ['oneway:'+k for k in MODES['car']]+['oneway'],
                'yes' if ring or h in ('motorway', 'motorway_link') else 'no')
    open_ = [one in ('no', '0', 'false') or one in marks for marks in (('yes', '1', 'true'), ('-1', 'reverse'))]
    for i, suffix in enumerate((':forward', ':backward')):
        open_[i] = open_[i] and first(t, [k+suffix for k in MODES['car']], 'yes') in ALLOW
    if not any(open_):
        return
    single = one not in ('no', '0', 'false')
    total = t.get('lanes', '')
    total = int(total) if total.isdigit() else 1 if single else 2
    forward, back = (through_lanes(t, suffix, single, total) if ok else 0
                     for ok, suffix in zip(open_, (':forward', ':backward')))
    speed = first(t, ['maxspeed', 'maxspeed:forward', 'maxspeed:backward'], '')
    speed = int(speed) if speed.isdigit() else 20 if h == 'living_street' else 0
    flags = (ONEWAY*(not all(open_)) | BRIDGE*(t.get('bridge', 'no') != 'no') | RING*ring)
    against = not open_[0]
    return h, flags, max(forward, back) if against else forward, 0 if against else back, speed, against


def region_roads(ways):
    """Every road cars may use, joined at the exact vertices the map shares.

    Rows hold name, class, flags, lanes each way, km/h and a line in decimetres.
    """
    facts = {w: fact for w, (t, _) in ways.items() if (fact := road(t))}
    uses = Counter(node for w in facts for node in {p[0] for p in ways[w][1]})
    rows = []
    for w in sorted(facts):
        t, points = ways[w]
        *head, against = facts[w]
        line, start = [points[0][1:]], 0
        for j in range(1, len(points)):
            if j < len(points)-1 and uses[points[j][0]] == 1:
                continue
            piece = [p[1:] for p in points[start:j+1]]
            line += LineString(piece).simplify(.4, preserve_topology=False).coords[1:] if j-start > 1 else piece[1:]
            start = j
        line = [(round(x*10), round(z*10)) for x, z in line]
        line = [p for i, p in enumerate(line) if not i or p != line[i-1]]
        if len(line) < 2:
            continue
        if against:
            line.reverse()
        rows.append([t.get('name:fi') or t.get('name'), *head, line])
    return rows


def read(meta):
    east, north = meta['origin']
    to_gk = Transformer.from_crs(4326,3879,always_xy=True)
    a,b,c,d = meta['bounds']
    west,south,right,top = Transformer.from_crs(3879,4326,always_xy=True).transform_bounds(
        east+a,north-d,east+c,north-b)
    ways, restrictions, gates = {}, [], {}
    stream = osmium.FileProcessor(PBF).with_locations().with_filter(
        osmium.filter.KeyFilter('highway','restriction','type','barrier','access','motor_vehicle'))
    for obj in stream:
        if obj.is_relation():
            if obj.tags.get('type') == 'restriction':
                restrictions.append((obj.id,dict(obj.tags),[(m.role,m.type,m.ref) for m in obj.members]))
            continue
        if obj.is_node():
            if 'barrier' in obj.tags or 'access' in obj.tags or 'motor_vehicle' in obj.tags:
                gates[obj.id] = dict(obj.tags)
            continue
        if not obj.is_way() or 'highway' not in obj.tags:
            continue
        if not any(l.location.valid() and west<l.lon<right and south<l.lat<top for l in obj.nodes):
            continue
        if not all(l.location.valid() for l in obj.nodes):
            continue
        points = []
        for l in obj.nodes:
            e,n = to_gk.transform(l.lon,l.lat)
            points.append((l.ref,round(e-east,3),round(north-n,3)))
        ways[obj.id] = dict(obj.tags),points
    return ways,restrictions,gates


def load_hri_stations(origin, directory=HRI_VOLUMES):
    """Load optional normalized HRI motor/cyclist count stations in city-local coordinates."""
    if not directory.is_dir():
        return []
    east, north = origin
    stations = []
    for path in sorted(directory.glob('*.json')):
        try:
            payload = json.loads(path.read_text())
        except (OSError, json.JSONDecodeError):
            continue
        rows = payload.get('stations') if isinstance(payload, dict) else None
        if not isinstance(rows, list):
            continue
        src_origin = payload.get('origin')
        dx = float(src_origin[0]) - east if isinstance(src_origin, list) and len(src_origin) == 2 else 0.0
        dz = north - float(src_origin[1]) if isinstance(src_origin, list) and len(src_origin) == 2 else 0.0
        for row in rows:
            if not isinstance(row, dict) or 'x' not in row or 'z' not in row or 'daily' not in row:
                continue
            stations.append({**row, 'x': round(float(row['x']) + dx, 3), 'z': round(float(row['z']) + dz, 3)})
    return stations


def graph(mode, ways, restrictions, gates, stations=()):
    rules = defaultdict(list)
    for rid,t,members in restrictions:
        keys = MODES[mode]
        if set(t.get('except','').split(';')).intersection(keys):
            continue
        rule = first(t,['restriction:'+k for k in keys]+['restriction'])
        if not rule and not any('conditional' in k for k in t):
            continue
        via = [ref for role,kind,ref in members if role=='via']
        targets = {ref for role,kind,ref in members if role=='to'}
        for role,kind,w in members:
            if role!='from' or w not in ways:
                continue
            if len(via)==1 and ('via','n',via[0]) in members:
                rules[w,via[0]].append((rule or 'closed',targets))
            else:
                # A via-way restriction needs traversal history. Exclude entry instead.
                for v in via:
                    if v in ways:
                        for node,*_ in ways[v][1]:
                            rules[w,node].append(('no_entry',{v}))
    valid = {w:list(lanes(t,mode)) for w,(t,_) in ways.items()}
    count = Counter(node for w,(_,pts) in ways.items() if valid[w] for node,*_ in pts)
    edges, starts = [], defaultdict(list)
    for w,(t,pts) in ways.items():
        if not valid[w]:
            continue
        start = 0
        for j in range(1,len(pts)):
            if j<len(pts)-1 and count[pts[j][0]]==1 and pts[j][0] not in gates:
                continue
            line = pts[start:j+1]
            start = j
            if any(dist(p[1:],q[1:])<.05 for p,q in zip(line,line[1:])):
                continue
            for sign,offset,turn,speed in valid[w]:
                seq = line[::sign]
                a,b = seq[0][0],seq[-1][0]
                gate = gates.get(b,{})
                if first(gate,MODES[mode],'yes') not in ALLOW or gate.get('barrier') not in (
                        None,'kerb','entrance','no','toll_booth'):
                    continue
                starts[a].append(len(edges))
                edges.append(dict(w=w,a=a,b=b,p=[p[1:] for p in seq],offset=offset,
                                  turn=turn,v=speed,next=[]))
    for e in edges:
        p,q = e['p'][-2:]
        heading = atan2(q[1]-p[1],q[0]-p[0])
        for i in starts[e['b']]:
            f = edges[i]
            if e['a']==f['b']:
                continue
            u,v = f['p'][:2]
            delta = atan2(v[1]-u[1],v[0]-u[0])-heading
            angle = atan2(sin(delta),cos(delta))
            if abs(angle)>2.35:
                continue
            if any(rule=='closed' or (rule.startswith('only_') != (f['w'] in targets))
                   for rule,targets in rules[e['w'],e['b']] if rule!='no_u_turn'):
                continue
            if len(starts[e['b']])>1:
                turn = 'through' if abs(angle)<.62 else 'right' if angle>0 else 'left'
                if not any(k in ('','none') or k.endswith(turn) for k in e['turn']):
                    continue
            e['next'].append(i)
    highway_by_way = {w: t.get('highway', 'unclassified') for w, (t, _) in ways.items()}
    multipliers = calibrate_edge_demand(edges, mode, stations=stations, highway_by_way=highway_by_way)
    for e, raw in zip(edges, multipliers):
        e['d'] = round(min(DEMAND_MAX, max(DEMAND_MIN, raw)), 3)
    print(mode,len(edges),'directed sections,',len([r for r in rules.values() if r]),'restricted approaches')
    return edges


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True,parents=True)
    city = Path(sys.argv[1] if len(sys.argv)>1 else 'web')/'city'
    meta = json.loads((city/'city.json').read_text())
    source = read(meta)
    stations = load_hri_stations(meta['origin'])
    result = dict(osm=sha256(PBF.read_bytes()).hexdigest(),origin=meta['origin'],
                  modes={m:graph(m,*source,stations=stations) for m in MODES},
                  roads=region_roads(source[0]))
    (OUT/'graph.json').write_text(json.dumps(result,separators=(',',':')))
