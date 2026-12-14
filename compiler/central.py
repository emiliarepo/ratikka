"""Additional city routes, fitted to the same elevation datum as the first five lines."""
import numpy as np

from . import arabia, etelataso, korkeus, nelonen, seiska, viikonloppu, vitolaiturit, ysi
from .geo import CENTRAL
from .terrain import project_rail

FAMILIES = {'1':viikonloppu, '1T':viikonloppu, '5T':viikonloppu,
            '4':nelonen, '10':nelonen, '5':vitolaiturit, '7':vitolaiturit,
            '6':arabia, '8':arabia, '9':ysi}


def correct(key, code, side, station, lead):
    module = FAMILIES.get(key.split('-')[0])
    # Ilmalantori is fitted by ysi.routes when it adds the loop marker.
    if module and module is not ysi:
        return module.correct(key, code, side, station, lead)
    return side, station


def platform(key, code):
    module = FAMILIES.get(key.split('-')[0])
    return module.PLATFORMS.get(code) if module else None


def turns(table):
    ysi.turns(table)
    viikonloppu.turns(table, include1=True)
    nelonen.turns(table)
    arabia.turns(table)


def register(bridges, routes):
    base = {r.key:r for r in routes}
    seiska.register(bridges, base, base)
    etelataso.register(bridges, base, base)
    # Line 6 uses the same physical pair of tracks as line 3 at Pitkäsilta.
    bridge = next(b for b in bridges if b['way'] == 'w34140075')
    for direction, prefix in enumerate(('s', 'r')):
        route = base[f'6-{direction}']
        ends = [bridge[prefix+str(i)] for i in range(2)]
        anchor = base[f'12-{direction}'].pose(ends)[:, [0,2]]
        d, station, _ = project_rail(route, anchor)
        if max(d) > .1 or abs((station[1]-station[0])-(ends[1]-ends[0])) > .1:
            raise ValueError(f'Recheck Pitkäsilta on {route.key}')
        bridge['ranges'][route.key] = station.round(4).tolist()


def separated(a, b, x, z):
    """Two lines cross the floor of Vallilanlaakso below the Hämeentie tracks."""
    u, v = a.split('-')[0], b.split('-')[0]
    if ((u in ('6','8') and v in ('11','13')) or
            (v in ('6','8') and u in ('11','13'))):
        return (x-923)**2+(z+3456)**2 < 20**2
    return False


def targets(r, existing, height, controls):
    y = korkeus._surface(r, height, controls)
    w = np.ones_like(y)
    for station, _, _, radius, level, grade, way in controls:
        if way in ('w30262108','w203860681'):
            mask = abs(r.station-station) <= radius
            y[mask] = level+grade*(r.station[mask]-station)
            w[mask] = 100
    if r.key.split('-')[0] in ('1','1T','8'):
        # The three services share both tracks through the railway cut.
        # The coarse DEM climbs onto the viaduct. Use one east ramp from
        # the end of the soffit for every service, in either direction.
        x,z = r.xy.T
        s = r.station[np.argmin((x+487)**2+(z+1735)**2)]
        east = (r.station-s)*(1 if r.key.endswith('-0') else -1)
        under = (east>=-69)&(east<=0)
        climb = (east>0)&(east<293)
        y[under], w[under] = 2.98, 1500
        y[climb], w[climb] = 2.98+.0485*east[climb], 20
    if r.key.startswith('5-'):
        # The quay DEM has voids along the navigable channel. Use the
        # engineering crest for Crusellinsilta and the surveyed abutments
        # at Kanavakatu rather than averaging across water.
        s = r.station if r.key=='5-0' else 5740.45-r.station
        bridge = (s>=950)&(s<=1080)
        y[bridge] = 7.82-(s[bridge]-1012.)**2/2600.
        w[bridge] = 100
        s = r.station if r.key=='5-0' else 5729.05-r.station
        canal = (s>=4685)&(s<=4710)
        y[canal] = 4.44+.01*(s[canal]-4685)
        w[canal] = 100
    best = np.full_like(y, .65)
    for ref in existing:
        d, _, h = project_rail(ref, r.xy)
        use = (d < best) & np.logical_not(separated(r.key,ref.key,*r.xy.T))
        best[use],y[use],w[use] = d[use],h[use],1e5
    return y,w


def extend(service, existing, height):
    from .north import road_speeds
    routes = {**ysi.routes(service), **viikonloppu.routes(service,include1=True),
              **nelonen.routes(service), **arabia.routes(service)}
    legs = [routes[f'{line}-{i}'] for line in CENTRAL if line in FAMILIES for i in range(2)]
    controls = {**seiska.CONTROLS, **etelataso.CONTROLS, **nelonen.CONTROLS, **arabia.CONTROLS}
    controls['7-1'] = seiska.CONTROLS['7-1'][:2]
    targets_y, weights = [], []
    for r in legs:
        y,w = targets(r,existing,height,controls.get(r.key,()))
        targets_y.append(y)
        weights.append(w)
        r.h = y
        r.finish()
    fitted = korkeus._fit(legs,np.concatenate(weights),np.concatenate(targets_y))
    for r,y in zip(legs,fitted):
        r.h = y
        r.xyz[:,1] = y
        road_speeds(r,existing)
    return legs
