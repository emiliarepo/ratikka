"""Join the two fitted approaches at their common Airport call."""
import numpy as np
import shapely as sh


def circuit(out, back):
    if out['stops'][-1]['id'] != back['stops'][0]['id'] or out['destination'] != 'Lentoasema':
        raise ValueError('The approaches must overlap at the same Airport berth')
    offset = out['last']-back['first']
    length = offset+back['length']
    s = np.linspace(0, length, int(np.ceil(length/2))+1)
    points, speed = [], []
    for arm, part in [(out, s[s < out['last']]), (back, s[s >= out['last']]-offset)]:
        axis = np.array(arm['points'])
        d = np.linspace(0, arm['length'], len(axis))
        points.append(np.column_stack([np.interp(part, d, values) for values in axis.T]))
        speed.extend(np.array(arm['speed'])[np.searchsorted(d, part, side='right')-1].tolist())
    stops = out['stops']+[dict(stop, s=round(offset+stop['s'], 3)) for stop in back['stops'][1:]]
    return dict(out, stops=stops, points=np.vstack(points).round(3).tolist(), speed=speed, length=length,
                last=stops[-1]['s'], destination=back['destination'], destinationSV=back['destinationSV'])


def underground(paths, tracks):
    """Split the two bores at paired hall ends. All rows run west to east."""
    axes = {}
    for line, first, last in [('P', 390071545, 390071512), ('I', 390071511, 389786397)]:
        track = tracks[line]
        segments = track['segments']
        ways = [s['way'] for s in segments]
        a, b = ways.index(first), ways.index(last)+1
        if not all(s['tunnel'] for s in segments[a:b]):
            raise ValueError('Unexpected open track under the airport')
        route = paths['routes'][line+'-0']
        points = np.array(route['points'])
        if line == 'I':
            points = points[::-1]
        axis = sh.LineString(points[:, ::2])
        ends = sorted(axis.project(sh.Point(track['points'][segments[i]['start']])) for i in [a, b])
        axes[line] = axis, points, ends

    p, _, (west, east) = axes['P']
    i, _, (iw, ie) = axes['I']
    if not 7900 < east-west < 8500 or not 7900 < ie-iw < 8500:
        raise ValueError('Check airport tunnel portals')
    tunnels, halls = [], {}
    ranges = [(west, iw)]
    for name, half in [('Aviapolis', 150), ('Lentoasema', 125)]:
        stop, = [s for s in paths['routes']['P-0']['stops'] if s['name'] == name]
        center = p.project(sh.Point(stop['x'], stop['z']))
        # The curved outer track is longer. Set the published hall length
        # on the island centreline while keeping each end normal to P.
        reach = half
        for _ in range(3):
            edges = [(d, i.project(p.interpolate(d))) for d in (center-reach, center+reach)]
            mean_length = sum(edges[1])/2-sum(edges[0])/2
            reach *= 2*half/mean_length
        ranges.extend(edges)
    ranges.append((east, ie))
    for j, (start, end) in enumerate(zip(ranges, ranges[1:])):
        pair = []
        for line, a, b in zip('PI', start, end):
            axis, pts, _ = axes[line]
            d = np.linspace(a, b, 41 if j%2 else int(np.ceil((b-a)/9))+1)
            distance = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts[:, ::2], axis=0), axis=1))]
            pair.append(np.column_stack([np.interp(d, distance, values) for values in pts.T]))
        if j%2:
            halls['aviapolis' if j == 1 else 'airport'] = np.mean(pair, axis=0).round(3).tolist()
        else:
            tunnels.extend(part.round(3).tolist() for part in pair)
    paths['rata']['airportTunnel'] = dict(tubes=tunnels, **halls)
    return [sh.LineString(np.array(part)[:, ::2]).buffer(16, cap_style='flat')
            for part in [*tunnels, *halls.values()]]
