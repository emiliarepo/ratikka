"""Directed weekday 1 and weekend 5T/1T. No harbour reversal."""
import numpy as np
from scipy.ndimage import gaussian_filter1d
from shapely import LineString
from shapely.ops import substring

from . import kolmonen, vitolaiturit
from .geo import points_at, xz
from .kierros import LEAD, TAIL, _check_join
from .rail import Alignment

CALLS = {'5T-0': (18, 'H0238', 'H0420'), '5T-1': (18, 'H0420', 'H0239'),
         '1-0': (27, 'H0446', 'H0285'), '1-1': (27, 'H0285', 'H0446'),
         '1T-0': (28, 'H0239', 'H0285'), '1T-1': (27, 'H0285', 'H0238')}
_NEXT = {'5T-0': '5T-1', '5T-1': '1T-0', '1T-0': '1T-1', '1T-1': '5T-0',
         '1-0': '1-1', '1-1': '1-0'}

# OSM way, YLRE part, usable limits relative to HSL projection, width (m).
# The crossing limits the forward edge for both 1T and 6.
HIETALAHDENTORI_OUTBOUND = (0, 468302, -26, 10, 2)
_EDGES = {
    'H0343': (696192176, 654626, -58.8, 14.5, 2.15),
    'H0446': (0, 97294, -15, 15, 2.2),
    'H0445': (86867209, 469083, -23, 22, 2.3),
    'H0241': (27177803, 51847, -77, 32, 2.35),
    'H0243': (28564643, 56004, -31, 11, 1.55),
    'H0245': (28564523, 76800, -26, 8, 2.65),
    'H0249': (28582676, 76835, -27, 6, 2.35),
    'H0271': (1197008523, 643075, -58, 6, 2.3),
    'H0275': (1271979379, 0, -22, 11, 2.4),
    'H0279': (1273330872, 0, -27, 14, 2.8),
    'H0281': (1273330869, 0, -20, 9.8, 1.45),
    'H0283': (28576942, 0, -35, 7, 2.2),
    'H0285': (28982157, 0, -19, 12, 2.1),
    'H0284': (28576943, 0, -26, 16, 2.5),
    'H0282': (1273330868, 0, -22, 6.8, 2.4),
    'H0280': (1273330871, 0, -29, 12, 2.6),
    'H0276': (1271979380, 0, -24, 11, 2.5),
    'H0272': (1197008519, 643081, -52, 16, 3.2),
    'H0314': (799503138, 546911, -37, 12, 2.05),
    'H0250': (28582673, 546776, -43, 13, 2.25),
    'H0248': (27176984, 76815, -41, 18, 2.65),
    'H0246': (28564522, 76799, -22, 13, 2.25),
    'H0244': (28564644, 97835, -28, 15, 2.6),
    'H0242': (27177804, 51848, -81, 29, 2.6),
    'H0449': (1368783186, 622467, -27, 6, 2.1),
    'H0444': (86867208, 469085, -20, 9, 2.45),
    'H0811': (34781956, 501187, -25, 10, 2.5),
    'H0807': HIETALAHDENTORI_OUTBOUND,
    'H0805': (209288660, 469255, -23, 14, 2.7),
    'H0808': (827361733, 621942, -28, 14, 2.1),
    'H0812': (0, 469542, -23, 12, 2),
}
PLATFORMS = {
    code: dict(length=round(b-a, 3), width=width,
               midOffset=round((a+b)/2-kolmonen._shift(a, b), 3),
               way=[f'w{way}'] if way else [])
    for code, (way, _, a, b, width) in _EDGES.items()
}
_SHARED = """
H0833 H0293 H0291 H0213 H0215 H0822 H0824 H0232 H0301 H0424 H0403 H0405
H0407 H0409 H0411 H0420 H0412 H0410 H0408 H0406 H0404 H0425 H0302 H0231
H0825 H0823 H0216 H0214 H0290 H0292 H0832 H0344 H0239 H0238
H0442 H0815 H0813 H0803 H0801 H0701 H0101 H0103 H0105 H0278 H0313 H0331
H0333 H0265 H0269 H0270 H0266 H0334 H0332 H0106 H0104 H0102 H0702 H0802
H0804 H0814 H0816 H0236 H0297 H0296 H0235
""".split()
PLATFORMS.update({code: (vitolaiturit.PLATFORMS if code in vitolaiturit.PLATFORMS
                         else kolmonen.PLATFORMS)[code] for code in _SHARED})


def correct(key: str, code: str, side: int, station: float, lead: float) -> tuple[int, float]:
    if key not in CALLS or code not in PLATFORMS:
        return side, station
    if code in _EDGES:
        _, _, a, b, _ = _EDGES[code]
        return 1, station + kolmonen._shift(a, b)
    if code in vitolaiturit.PLATFORMS:
        return vitolaiturit.correct('5-'+key[-1], code, side, station, lead)
    return kolmonen.correct('2-'+key[-1], code, side, station, lead)


def turns(table, include1=False):
    for key, following in _NEXT.items():
        if include1 or key == '5T-0':
            table[key] = dict(to=following, reverse=False)
    return table


def _pohjolanaukio(incoming, outgoing):
    """Ease the 11° joint on one-way w53185059 across the GTFS shape cut."""
    joint = np.array([25497488.461, 6678202.727])
    if any(np.linalg.norm(p-joint) > .001 for p in (incoming.coords[-1], outgoing.coords[0])):
        raise ValueError('Recheck Pohjolanaukio cut on w53185059')
    # Sample both sides together. Fade back to the original curve within 8 m.
    d = np.linspace(0, 8, 33)
    raw = np.vstack((points_at(incoming, incoming.length-d[:0:-1]), points_at(outgoing, d)))
    weight = np.cos(np.linspace(-np.pi/2, np.pi/2, len(raw)))[:, None]**2
    delta = (gaussian_filter1d(raw, 7, axis=0)-raw)*weight
    if np.max(np.linalg.norm(delta, axis=1)) > .22:
        raise ValueError('Check Pohjolanaukio smoothing displacement')
    curve = raw + delta
    a = substring(incoming, 0, incoming.length-8)
    b = substring(outgoing, 8, outgoing.length)
    return (LineString([*list(a.coords)[:-1], *curve[:33]]),
            LineString([*curve[32:], *list(b.coords)[1:]]))


def _kampintori(line, joint):
    """Ease a single matched shape joint without shifting the nearby platforms."""
    xy = np.array(line.coords)
    distance = np.linalg.norm(xy-joint, axis=1)
    if distance.min() > .001:
        raise ValueError('Recheck Kampintori shape joint')
    use = distance < 8
    weight = np.cos(distance[use]*np.pi/16)**2
    delta = (gaussian_filter1d(xy, 1.1, axis=0)[use]-xy[use])*weight[:, None]
    if np.max(np.linalg.norm(delta, axis=1)) > .06:
        raise ValueError('Recheck Kampintori rail displacement')
    xy[use] += delta
    return LineString(xy)


def routes(service, include1=False):
    """Borrow the adjacent 1T rail at both cuts even for standalone 5T."""
    lines = {}
    for key, expected in CALLS.items():
        if not include1 and key.startswith('1-'):
            continue
        data = service[key]
        stops = data['stops']
        if (data['fallback'] or key != f"{data['line']}-{data['direction']}" or
                (len(stops), stops[0]['code'], stops[-1]['code']) != expected):
            raise ValueError(f'Recheck full matched service {key}')
        lines[key] = LineString(data['points'])

    lines['5T-0'] = _kampintori(lines['5T-0'], (25496149.252, 6672629.492))
    lines['5T-1'] = _kampintori(lines['5T-1'], (25496148.774, 6672634.972))
    if include1:
        for line_id in ("1", "1T"):
            a, b = line_id+"-0", line_id+"-1"
            lines[a], lines[b] = _pohjolanaukio(lines[a], lines[b])

    result = {}
    for key, line in lines.items():
        if not include1 and key.startswith('1T-'):
            continue
        previous = next(k for k, v in _NEXT.items() if v == key)
        following = _NEXT[key]
        for a, b in ((previous, key), (key, following)):
            if service[a]["stops"][-1]["code"] == "H0285":
                # Half-metre chords on this tight loop.
                _check_join(substring(lines[a], -0.5, lines[a].length), substring(lines[b], 0, .5))
            else:
                _check_join(lines[a], lines[b])
            if service[a]['stops'][-1]['id'] != service[b]['stops'][0]['id']:
                raise ValueError(f'Check through platform {a} to {b}')
        before = lines[previous]
        lead = substring(before, before.length-LEAD, before.length)
        tail = substring(lines[following], 0, TAIL)
        path = [*list(lead.coords)[:-1], *line.coords, *list(tail.coords)[1:]]
        props = dict(service[key], points=list(line.coords), length=line.length)
        route = Alignment(key, props, xz(path), lead.length)
        s = np.array([p['s'] for p in route.stops])
        if (not np.isfinite(s).all() or s[0] < 30 or s[-1]+30 > route.line.length
                or np.any(np.diff(s) <= 0)):
            raise ValueError(f'Check car coverage and stop order on {key}')
        result[key] = route
    return result


def platform_pose(track, stop, seq):
    """Platform reference only. Keep the vehicle on the unmodified rail."""
    pose = track.pose(seq)
    if stop['code'] == 'H0285':
        # The Valmet ends swing out on the tight left-hand loop.
        pose[:, 0] -= pose[:, 4]*.55
        pose[:, 2] += pose[:, 3]*.55
    return pose
