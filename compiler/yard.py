"""Helsinki Central. Trace terminal roads north from the mapped stop blocks."""
from math import atan2, cos, sin
import numpy as np
from shapely import box
from .geo import X0, Z0

ANGLE = .052
C, S = cos(ANGLE), sin(ANGLE)
AREA = box(-390, -620, -178, -145)
NORTH = -500.
EDGE = 1.8


def local(g):
    return np.round((np.asarray(g.coords) + [200, 100]) @ [[C, S], [-S, C]], 3).tolist()


def on(points, z):
    for (x, a), (u, b) in zip(points, points[1:]):
        if b <= z <= a:
            return x + (u-x)*(z-a)/(b-a)
    raise ValueError(f'No rail at {z} on {points}')


def trace(city):
    stops = sorted([(local(f.g)[0], f.id) for f in city.nodes.near(AREA)
                    if f.get('railway') == 'buffer_stop'], reverse=True)
    links, platforms = {}, {}
    for w in city.ways.near(AREA):
        if w.get('railway') == 'platform' and w.get('ref'):
            platforms[w.get('ref')] = (w.id, min(z for x,z in local(w.g)))
        if w.get('railway') != 'rail':
            continue
        p = local(w.g)
        if p[0][1] < p[-1][1]:
            p.reverse()
        links.setdefault(tuple(p[0]), []).append((w.id, p))
    if len(stops) != 19:
        raise ValueError(f'Expected 19 Helsinki Central buffer stops, found {len(stops)}')
    tracks, pads, branches = [], [], []
    for n, ((bx,bz), node) in enumerate(stops, 1):
        ref = str(n)
        platform, end = platforms[ref]
        # Include the braking runout behind the stop. At points stay on the
        # through alignment and retain the diverging stock rails separately.
        way, points = next((i,p.copy()) for entries in links.values() for i,p in entries
                           if p[-1] == [bx,bz])
        ids = [way]
        while points[-1][1] > NORTH:
            x,z = points[-1]
            choices = sorted(links[x,z], key=lambda item: abs(atan2(item[1][1][0]-x,z-item[1][1][1])))
            for i,p in choices[1:]:
                branches.append(dict(id=i, points=crop(p)))
            i,p = choices[0]
            ids.append(i)
            points.extend(p[1:])
        points = crop(points)
        side = -1 if n%2 else 1
        z = round(bz-42, 3)
        x = on(points,z)
        yaw = atan2(on(points,z+37.6)-on(points,z-37.6),75.2)
        pads.append(dict(track=n, ref=ref, name='Raide '+ref, x=x, z=z, y=3.55,
                         side=side, yaw=yaw, bufferZ=bz, platformX=x+side*3.9))
        tracks.append(dict(track=n, points=points, side=side, ids=ids, buffer=node,
                           stop=[bx,bz], platform=platform, end=max(end,NORTH)))
    return tracks, pads, branches


def crop(points):
    return [p for p in points if p[1] > NORTH] + [[round(on(points,NORTH),3), NORTH]]


def sections(tracks):
    """Sweep between successive changes of width, splitting at every rail bend."""
    spans = []
    cuts = {z for t in tracks for x,z in t['points']} | {t['end'] for t in tracks}
    cuts.update([-53.3,-166.7,-182.3,-194,-231.5,-262,-413,-478])
    cuts = sorted(cuts, reverse=True)
    for a,b in zip(cuts,cuts[1:]):
        mid = (a+b)/2
        west = (-82 if mid > -166.7 else -90 if mid > -182.3 else
                -147 if mid < -194 else -104)
        east = -13 if mid > -231.5 else 8.6
        if mid < -478:
            west = -141
        # Every pair shares a ballast trough. Single track 1 is outermost.
        banks = []
        for i in range(0,19,2):
            pair = tracks[max(i-1,0):i+1]
            active = [t for t in pair if t['points'][0][1] >= mid]
            if not active:
                continue
            left, right = active[-1], active[0]
            banks.append(([on(left['points'],z)-EDGE for z in (a,b)],
                          [on(right['points'],z)+EDGE for z in (a,b)], left, right))
        def add(kind, lo, hi, track):
            spans.append([kind,track,a,b,*[round(x,3) for x in (*lo,*hi)]])
        hi = [east,east]
        for lo,r,ltrack,rtrack in banks:
            n = rtrack['track']
            add('deck' if n != 1 and mid >= min(rtrack['end'], tracks[n-2]['end']) else 'bed',r,hi,n)
            add('bed',lo,r,n)
            hi = lo
        add('deck' if mid >= -478 else 'bed',[west,west],hi, banks[-1][2]['track'] if banks else 0)
    # Merge adjacent planar pieces. Coincident millimetre cuts otherwise
    # produce thousands of slivers along the straight boarding faces.
    merged = []
    tails = {}
    for span in spans:
        kind,n,a,b,l,m,r,s = span
        key = (kind,n,a,l,r)
        prev = tails.pop(key,None)
        if prev and all(abs(u+(w-u)*(prev[2]-a)/(prev[2]-b)-v) < .0008
                        for u,v,w in [(prev[4],l,m),(prev[6],r,s)]):
            prev[3],prev[5],prev[7] = b,m,s
            span = prev
        else:
            merged.append(span)
        tails[kind,n,b,m,s] = span
    return merged


def prepare(city):
    tracks,pads,branches = trace(city)
    spans = sections(tracks)
    # Keep terrain triangles, painted surfaces and DEM noise below the bed.
    x,z = np.meshgrid(np.arange(-390,-177), np.arange(-620,-144))
    u,v = (x+200)*C-(z+100)*S, (x+200)*S+(z+100)*C
    area = np.s_[-620-Z0:-144-Z0,-390-X0:-177-X0]
    h = city.land.h[area].copy()
    west = np.where(v > -166.7,-82,np.where(v > -182.3,-90,np.where(v > -194,-104,-147)))
    east = np.where(v > -231.5,-13,8.6)
    d = np.maximum.reduce([west-u,u-east,v+53.3,-500-v])
    # Leave a flush walking threshold around the apron. Depress only the
    # track troughs, with room for a full one-metre terrain triangle.
    weight = np.clip((5-d)/4,0,1)
    h += (4.0-h)*weight
    # Where the square meets the arcade and entrance at no. 5 the DTM
    # follows the 2003 lower ground floor. Blend to the public forecourt
    # from both ends of the square and leave the bus lane untouched.
    delta = np.maximum.reduce([-167.65-u,u+104.,v+181.55,-200-v])
    w = np.clip((3.75-delta)/3.75,0,1)
    target = np.clip(4.022+.004*(u+149.),3.93,4.049)
    h += (target-h)*w
    for kind,_,a,b,l,m,r,t in spans:
        if kind != 'bed':
            continue
        f = np.clip((a-v)/(a-b),0,1)
        inside = (v<=a+1.5)&(v>=b-1.5)&(u>=l+(m-l)*f-1.5)&(u<=r+(t-r)*f+1.5)
        h[inside] = 3.14
    city.land.put(area,h)
    return dict(tracks=tracks,pads=pads,branches=branches,spans=spans,
                supports=[[x,z,.56] for x in (-144,-127.9,-111.9,-95.8,-84)
                          for z in (-198,-226) if x != -84 or z == -198])


def frame(u,v):
    return [round(-200 + C*u + S*v, 3), round(-100 - S*u + C*v, 3)]


def exclude(forbid, ground):
    from .layout import PAVE
    x,z = np.meshgrid(np.arange(-397,-175), np.arange(-622,-140))
    u,v = (x+200)*C-(z+100)*S, (x+200)*S+(z+100)*C
    west = np.where(v > -166.7,-82,np.where(v > -182.3,-90,np.where(v > -194,-104,-147)))
    east = np.where(v > -231.5,-13,8.6)
    d = np.maximum.reduce([west-u,u-east,v+53.3,-500-v])
    mask = d < 1.15
    a = (z[mask]-Z0, x[mask]-X0)
    forbid[a] = True
    ground[a] = PAVE


def eliel_walls():
    # Project the public ground floor instead of blocking the entire span of
    # the upper office floors. The piers use the same coordinates as the deck.
    def ring(x0,x1,z0,z1):
        return [[frame(x,z) for x,z in [(x0,z0),(x1,z0),(x1,z1),(x0,z1),(x0,z0)]]]
    return [ring(-166.45,-147.1,-231.25,-189.3),ring(-166.45,-123.6,-194.0,-185.7),
            ring(-143,-132.3,-185.7,-183.54),ring(-147.1,-104.5,-198.8,-194.0)]


def forecourts(city):
    from shapely import Polygon
    from .layout import STONE
    from .geo import Feature, Layer

    def patch(x0,x1,z0,z1):
        return Polygon([frame(x0,z0),frame(x1,z0),frame(x1,z1),frame(x0,z1)])
    walk = [
        Feature('eliel-5-forecourt',patch(-167.5,-104.05,-198.8,-181.35),
                dict(material=STONE,priority=17)),
        Feature('eliel-5-arcade',patch(-172,-147.15,-194,-180.16),
                dict(material=STONE,priority=11)),
        Feature('asema-apron',patch(-136.8,-82,-202,-165.38),
                dict(material=STONE,priority=3)),
        Feature('asema-main',patch(-100,0,-13.1,6.1),dict(material=STONE,priority=3)),
        Feature('asema-wing',patch(-110,-90,-165.38,-12),dict(material=STONE,priority=3)),
    ]
    city.surfaces = Layer([*city.surfaces,*walk])
    city.counts['surfaces'] = len(city.surfaces)
