"""Non-revenue Nihti turn, in matched EPSG:3879 metres before route leads."""
import numpy as np
from scipy.ndimage import gaussian_filter1d
from shapely import LineString, Point
from shapely.ops import substring

from .geo import CACHE, points_at, read

ENTRY, LOOP, EXIT = 986960986, 987231683, 960987599
TAIL = 30.


def _tracks():
    return {f['properties']['id']: LineString(f['geometry']['coordinates'])
            for f in read(CACHE/'rails/tracks.geojson')['features']
            if f['properties']['id'] in (ENTRY, LOOP, EXIT)}


def loop_mask(chain, bounds):
    """Samples on the detached loop. Use unled 13-1 chainage."""
    chain = np.asarray(chain)
    return (chain >= bounds['entry']) & (chain <= bounds['exit'])


def _smooth(path, end):
    """Filter equally spaced samples with straight padding at the matched join."""
    step = .5
    sigma = 5.5 / step
    pad = int(4*sigma)
    t = np.arange(-pad, int(end/step)+pad+1)*step
    origin = np.array(path.coords[0])
    xy = points_at(path, np.maximum(t, 0))-origin
    xy[:pad] = t[:pad,None]*xy[pad+1]/step
    curve = gaussian_filter1d(xy, sigma, axis=0)
    # Compensate most of the inward drift on circular arcs. Retain some
    # smoothing through the short, uneven chords at the north-west bend.
    curve -= .35*sigma**2*np.gradient(np.gradient(curve,axis=0),axis=0)
    w = np.clip(np.minimum(t, end-t)/10, 0, 1)
    curve = xy + (curve-xy)*(w*w*(3-2*w))[:,None]
    return curve[pad:-pad]+origin


def connect(raw13_1, raw13_0):
    """Extend only 13-1 in place. Return unled chainages for grade and speed."""
    arrival = raw13_1['stops'][-1]
    departure = raw13_0['stops'][0]
    if (raw13_1['fallback'] or raw13_0['fallback'] or
            (arrival['code'], departure['code']) != ('H0871', 'H0870')):
        raise ValueError('Expected matched Nihti termini H0871 and H0870')
    tracks = _tracks()
    if not {ENTRY, LOOP, EXIT} <= tracks.keys():
        raise ValueError('Missing Nihti rail way')
    entry, loop, exit = (tracks[i] for i in (ENTRY, LOOP, EXIT))
    incoming = LineString(raw13_1['points'])
    tip = Point(incoming.coords[-1])
    start = Point(raw13_0['points'][0])
    platform = Point(departure['x'], departure['y'])
    stop = exit.project(platform)
    if (tip.distance(entry) > .01 or start.distance(exit) > .01 or
            entry.coords[-1] != loop.coords[0] or loop.coords[-1] != exit.coords[0] or
            not 0 < entry.length-entry.project(tip) < 20 or
            not 20 < exit.project(start)-stop < TAIL or stop+TAIL > exit.length or stop < 60 or
            platform.distance(exit) > 6):
        raise ValueError('Recheck Nihti switches and departure against the track extract')

    approach = substring(entry, entry.project(tip), entry.length)
    path = LineString([tip.coords[0], *list(approach.coords)[1:],
                       *list(loop.coords)[1:], *list(exit.coords)[1:]])
    # Resume the exact straight stock rail 20 m before the platform. Keep
    # every mapped vertex from there through the outbound route origin.
    join = approach.length + loop.length + stop - 20
    curve = _smooth(path, join)
    tail = substring(exit, stop-20, stop+TAIL)
    if Point(curve[-1]).distance(Point(tail.coords[0])) < .1:
        curve = curve[:-1]
    extension = LineString([*curve, *tail.coords])
    if not extension.is_simple or extension.hausdorff_distance(
            substring(path, 0, join+20+TAIL)) > .45:
        raise ValueError('Nihti turn departs from mapped rail')
    length = incoming.length + extension.length
    raw13_1['points'].extend([list(p) for p in list(extension.coords)[1:]])
    raw13_1['length'] = length
    raw13_1['stops'].append(dict(departure, s=length-TAIL, offset=exit.distance(platform)))
    return dict(arrival=arrival['s'], matched=incoming.length,
                entry=incoming.length+extension.project(Point(loop.coords[0])),
                exit=incoming.length+extension.project(Point(loop.coords[-1])),
                departure=length-TAIL, end=length)
