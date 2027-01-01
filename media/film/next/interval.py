"""Vuoroväli, the trailer: 53 bars on the grid of its music. All times are beats, 28 frames each at 60 a second.

.venv/bin/python media/film/next/interval.py CITY         print the cue sheet and look for mistakes, without a browser
Places are named by stop, so another city moves them.
"""
import gzip
import json
from functools import lru_cache
from math import atan2, cos, degrees, hypot, pi, radians, sin
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent/'trailer'))
import cycles  # noqa: E402
import shots as kit  # noqa: E402
from shots import WORLD, beside, between, glide, platform, rings, shot, station  # noqa: E402

CITY = None
ROOFS = {'bw179049897', 'bw322325721'}  # Outlines that the game draws as an open platform roof.
DOOR = -27.55  # The last door of a Sm5, from the middle of the train.
IDLE = ('15-0', 11600, 12)  # An idle tram far away keeps the clock.


def sky(season, weather, **more):
    return dict(season=season, weather=weather, **more)


SPRING, SUN, CLOUDS, FALL = sky('spring', 'clear'), sky('summer', 'clear'), sky('summer', 'clouds'), sky('autumn', 'clouds')
WET, SNOW, FROST, EVEN = sky('autumn', 'rain'), sky('winter', 'snow'), sky('winter', 'clouds'), sky('summer', 'overcast')


@lru_cache
def routes():
    return json.loads(gzip.open(CITY/'city/paths.rc').read())['routes']


def stop(key, name, plus=0):
    """Metres along a line at a stop."""
    return round(next(s['s'] for s in routes()[key]['stops'] if s['name'].startswith(name))+plus, 1)


def rail(key, s, right=0, up=0):
    """A point beside a line in the world."""
    line = routes()[key]
    if 'of' in line:
        # Another platform at one end, and the same way from there on.
        base = routes()[line['of']]
        s, line = s+(base['length']-line['length'] if 'start' in line else 0), base
    p = line['points']
    s *= (len(p)-1)/line['length']
    i = max(0, min(len(p)-2, int(s)))
    a, b = p[i], p[i+1]
    n = hypot(b[0]-a[0], b[2]-a[2])
    tx, tz = (b[0]-a[0])/n, (b[2]-a[2])/n
    return [round(a[0]+(b[0]-a[0])*(s-i)-tz*right, 2), round(a[1]+(b[1]-a[1])*(s-i)+up, 2), round(a[2]+(b[2]-a[2])*(s-i)+tx*right, 2)]


def world(keys):
    """Keys of (beat, point)."""
    return [[b, *p] for b, p in keys]


def bearing(a, b):
    return degrees(atan2(b[0]-a[0], a[2]-b[2]))


def plunge(eye, start, end):
    """Look along with a fall or a climb. `start` and `end` are beat, compass bearing and pitch, and the view turns evenly between them."""
    a, b = start, end
    turn = (b[1]-a[1]+180) % 360-180
    path, look, last = [], [], eye[-1][0]
    for i in range(int(last*4)+1):
        t = i/4
        q = max(0, min(1, (t-a[0])/(b[0]-a[0])))
        q = q*q*(3-2*q)
        yaw, pitch = radians(a[1]+turn*q), radians(a[2]+(b[2]-a[2])*q)
        x, y, z = between(eye, t)
        # Both go out as the same dense keys. A camera a few metres beside its path would see its aim above it.
        path.append([t, round(x, 2), round(y, 2), round(z, 2)])
        look.append([t, *(round(v, 2) for v in (x+20*cos(pitch)*sin(yaw), y+20*sin(pitch), z-20*cos(pitch)*cos(yaw)))])
    return dict(eye=path, look=look)


def fly(points, beats, ease=0, corner=.3, turn=1.6):
    """Along straight pieces at an even speed for this many beats. The last `ease` beats slow down to a halt."""
    marks = [0]
    for a, b in zip(points, points[1:]):
        marks.append(marks[-1]+hypot(*(q-p for p, q in zip(a, b))))
    pace, way = [], 0
    for i in range(beats*4+1):
        pace.append([i/4, way])
        way += min(1, (beats-i/4)/ease+.1) if ease else 1
    keys = []
    # A point every metre keeps the camera on the straight line between two corners.
    for a, b, m, n in zip(points, points[1:], marks, marks[1:]):
        steps = max(1, round(n-m))
        keys += [[(m+(n-m)*i/steps)*beats/marks[-1], *(p+(q-p)*i/steps for p, q in zip(a, b))] for i in range(steps)]
    return glide([*keys, [beats, *points[-1]]], [[b, w*beats/pace[-1][1]] for b, w in pace], corner, turn, 1)


def trip(points, beats, speeds):
    """Along a line of points in one take. `speeds` are beats and paces against each other, which set how the way is shared out."""
    marks = [0]
    for a, b in zip(points, points[1:]):
        marks.append(marks[-1]+hypot(*(q-p for p, q in zip(a, b))))
    way = [0]
    for i in range(beats*4):
        way.append(way[-1]+between(speeds, i/4)[0])
    pace = [[i/4, w*marks[-1]/way[-1]] for i, w in enumerate(way)]
    keys = []
    # A point every metre keeps the camera on the straight line between two corners.
    for a, b, m, n in zip(points, points[1:], marks, marks[1:]):
        steps = max(1, round(n-m))
        keys += [[m+(n-m)*i/steps, *(p+(q-p)*i/steps for p, q in zip(a, b))] for i in range(steps)]
    return glide([*keys, [marks[-1], *points[-1]]], pace, .5, 1.5, .8)


def ten(name, beats, film, start=0, closer=None):
    """A film that ten.py makes, from the second `start` on. `closer` is the share of the width that is shown, and where it begins from the left and from the top."""
    return dict(name=name, kind='ten', frames=beats*kit.BEAT, film=film, start=start, closer=closer)


def tiles():
    """Station after station for the grid: first beat, corner and shot. All four change on each beat.
    The camera walks and the trains roll in slowly: at 15 metres a second lamps, benches and doors passed as more than three flashes a second."""
    def metro(name, at=30, side=-8, up=4.2, stock=None, **kw):
        if stock:
            kw['meet'] = dict(direction=1, station=name, lead=1.2, stock=stock)
        return station('t-'+name.lower(), 1, name, [[0, at, side, up], [1, at-2.5, side, up]], [[0, at-52, side, up+1.4], [1, at-54.5, side, up+1.4]], **{'hide': ['water'], **kw})

    def train(name, line, right, up=2.8, weather=EVEN, hour=13, run=(4, 8)):
        # The train comes in beside the camera.
        return platform('t-'+name.lower(), 1, stop(line, name, -34), 17, [[0, 52, right, up], [1, 48, right, up]], [[0, 6, 0, 2.8], [1, 12, 0, 2.8]], hour, line=line, sky=weather, run=[[0, run[0]], [1, run[1]]])

    def tram(name, line, right=4.4, hour=13, weather=CLOUDS):
        return shot('t-'+name.lower(), 1, line, stop(line, name, -16), 9, hour, 52, sky=weather,
                    cam={'in': 'track', 'eye': [[0, 38, right, 2.3], [1, 35, right, 2.3]], 'look': [[0, 4, 0, 2.2], [1, 8, 0, 2.2]]})
    grid = [[metro('Kivenlahti'), train('Aviapolis', 'P-0', 4.6), tram('Kalasatama', '13-0'), metro('Siilitie', -20, -3.7, hour=17, hide=[])],
            [train('Huopalahti', 'P-0', 4.6), metro('Itäkeskus', 26, -7, 2.65, hide=[]), metro('Lauttasaari', 32), tram('Huutokonttori', '9-0', hour=16)],
            [metro('Tapiola', 27, -7), tram('Karhupuisto', '9-0', hour=22, weather=WET), train('Pasila', 'P-0', 4.2), metro('Urheilupuisto')],
            [train('Leppävaara', 'E-0', 4.6), metro('Aalto-yliopisto', 40), tram('Nihti', '12-0', hour=20), train('Tuomarila', 'U-0', -4)],
            [metro('Kamppi', 32), train('Kivistö', 'P-0', 3.3), tram('Kaivopuisto', '3-1', hour=18, weather=SUN), metro('Hakaniemi', 30, -5.4, 3, stock='M100')],
            [tram('Maari', '15-0'), metro('Matinkylä', 30), train('Myyrmäki', 'P-0', -3.6, hour=17, weather=SUN, run=(-4.5, -2.5)), metro('Kulosaari', 26, 5, 3, hide=[], hour=18)],
            [metro('Espoonlahti', 30), tram('Linnanmäki', '3-0', weather=FALL), metro('Sörnäinen', 30, -5.4, 3), train('Malmi', 'K-0', 4.4)],
            [train('Vehkala', 'P-0', 4.6), metro('Ruoholahti', 8), metro('Vuosaari', 22, -4.5, 3, hide=[], hour=17), tram('Arabiankatu', '6-0', weather=SNOW, hour=16)]]
    return [(n, corner, t) for n, row in enumerate(grid) for corner, t in enumerate(row)]


def board():
    """Rows of (bar at which a part starts, part, shots). `short` marks the beats that go into the 30-second cut."""
    first, bridge, zoo = stop('9-0', 'Karhupuisto'), stop('12-0', 'Korkeasaari', 1250), stop('12-0', 'Korkeasaari')
    x, y, z = rail('9-0', first)
    # Down the street towards a tram that comes the other way and passes close by.
    # It keeps between the two tracks, where no pole and no tree stands.
    fall = [[0, 302.37, 287.42, -1848.76], [4, 308.12, 139.14, -1723.93], [7.2, 312.12, 72.65, -1649.04], [10.2, 314.69, 37.9, -1599.09], [12.9, 318.38, 25.83, -1574.86], [16, 322.89, 24.17, -1567.74]]
    # Helsinki Central: down the long axis of the halls. The cut comes before the well of the stairs opens.
    # First metres east and south in the building.
    c, n = cos(.052), sin(.052)
    halls = [[u*c+v*n-200, y, v*c-u*n-100] for u, y, v in [(-47.5, 6.6, -40), (-47.5, 6.3, -32)]]
    # At a walk. Faster, the beams and doors of the halls passed as nine flashes a second.
    hall = trip(halls, 8, [[0, 1], [8, 1]])
    # At a walk through the Compass hall towards the long escalators. The whole way down flashed: beams, pillars and lit adverts passed too fast.
    compass = dict(eye=[[0, -284.6, -2.11, -63.69], [2, -286.79, -2.2, -63.54], [4, -289.16, -2.29, -63.32], [6, -291.45, -2.3, -62.6], [8, -293.72, -2.3, -61.85], [10, -295.82, -2.3, -61.16]],
                   look=[[0, -294.57, -2.54, -63.0], [2, -296.72, -2.56, -62.45], [4, -298.91, -2.45, -61.08], [6, -300.99, -2.32, -59.6], [8, -303.23, -2.3, -58.73], [10, -305.32, -2.3, -58.04]])
    street = dict(key='9-0', s=stop('9-0', 'Kaarlenkatu', 40))
    lamps = [0, 0]
    for i in range(8):
        lamps += [i*.5+.25, 18+24*i, (i+1)*.5, 18+24*i]
    year = stop('4-0', 'Munkkin. puistotie', -60)
    cab = lambda name, i, weather, hour: shot(name, 2, '4-0', year+9*2*i*28/60, 9, hour, 62, view='cab', angle=[0, .02], sky=weather, warm=3)
    sweep = [[10.4*i/8, *rail('12-0', bridge+26.1+14*i, *p)] for i, p in enumerate([(9, 2.6), (14, 4), (24, 9), (35, 17), (44, 27), (50, 39), (53, 54), (53, 74), (49, 100)])]
    high = rail('12-0', bridge+240)
    # The stay cables stand 12.2 m apart, and the camera leaves the bridge between two of them.
    # One climb without a cut: beside the tram first, then straight up while the view turns from the tram to the ground.
    eye = [*sweep, [12, high[0]+20, 180, high[2]], [13.8, high[0], 310, high[2]], [16, high[0], 480, high[2]]]
    up = plunge(eye, (9.2, bearing(sweep[8][1:], rail('12-0', bridge+14*10.4*28/60)), -50), (15.5, 0, -88))
    for i, (b, *at) in enumerate(up['eye']):
        tram = rail('12-0', bridge+14*b*28/60, 0, 2.4)
        far, q = hypot(*(p-q for p, q in zip(tram, at))), max(0, min(1, (b-7.6)/6.4))
        q = q*q*(3-2*q)
        up['look'][i] = [b, *(round(l*q+(v+(p-v)*20/far)*(1-q), 2) for l, p, v in zip(up['look'][i][1:], tram, at))]
    rows = [
        (1, 'Out of the sky', [
            # Dawn, while the long row of houses still lies in the shade: in the sun its dark windows drift by as seven flashes a second.
            shot('rise', 16, '9-0', first-37, 9.5, 8.2, 50, sky=sky('summer', 'clear', hour=[[0, 5]], air=2.5), warm=3, shade=dict(at=[*rail('9-0', first+130)], half=330),
                 cam=dict(**WORLD, eye=fall, look=[[0, *rail('9-0', first+75, 0, 0)], [5, *rail('9-0', first+40, 0, 0)], [8, *rail('9-0', first+20, 0, 2)], [12, *rail('9-0', first+6, 0, 2.6)], [16, *rail('9-0', first+28, -.6, 2)]])),
        ]),
        (5, 'Everything that moves', [
            shot('sea', 4, *IDLE, 20.4, 48, sky=sky('summer', 'clear', hour=[[0, 4.6]], wind=.25), meet=dict(direction=0, s=26455, lead=1), cam={'in': 'metro', 'eye': [[0, -40, -17, 14], [4, -8, -9.5, 5]], 'look': [[0, 20, 0, 2], [4, 34, 0, 2]]}),
            # The light rail in a snowstorm, without a straight step in the deep snow below.
            ten('snowstorm', 4, 'f-6c-4', closer=(.74, 0, .12)),
            shot('banaani', 4, *IDLE, 23.7222, 40, sky=WET, warm=6, scene='work', seed=8, hide=['people'], cam={'in': 'work', 'eye': [[0, 30, 1.5, 1.1], [2, 19, 1.7, 1], [4, 6.5, 2.3, .9]], 'look': [[0, 0, 0, 1.6], [2.6, 0, 0, 1.4], [4, .5, .4, .9]]}),
        ]),
        (8, 'Drive, ride, walk, cycle', [
            shot('cabtrain', 4, 'I-0', 11195, 30, 12.43222+2/3600, 62, view='cab', angle=[.04, .25], sky=FALL, warm=3),
            shot('seat', 4, '12-0', bridge, 6, 20.6, 62, view='saloon', seat=11, angle=[1.43, -.14], sky=sky('summer', 'clear', hour=[[0, 17.4]])),
            shot('walk', 4, '4-0', stop('4-0', 'Lasipalatsi', 44), 8, 13-3.7/3600, 46, scene='person', tracksBehind=True, warm=4, sky=SUN,
                 cam={'in': 'person', 'eye': [[0, -.85, -3.2, 1.26]], 'look': [[0, .15, 0, 1]]}),
            ten('cycle', 4, 'f-bike-15'),
        ]),
        (12, 'On your phone', [
            # phone.py makes it from what is on its glass and the first two beats of the ride.
            dict(name='phone', kind='render', frames=8*kit.BEAT, of=[
                dict(name='glass', kind='drive', key='12-0', s=stop('12-0', 'Kruunuvuori', -500), speed=11, hour=16.2, season='summer', weather='clouds', frames=8*kit.BEAT, fps=kit.FPS, seed=7, upright=True)]),
        ]),
        (14, 'From the trains to the Metro', [
            shot('take', 6, '15-0', 11600, 12, 12, 74, warm=2, hide=['water'], skip=2*kit.BEAT, cam=dict(**WORLD, **hall)),
            shot('compass', 8, '15-0', 11600, 12, 12, 74, warm=2, hide=['water'], cam=dict(**WORLD, **compass)),
            station('deep', 6, 'Rautatientori', [[0, 13, -5.4, 3.2], [6, 7.5, -4.9, 3]], [[0, -27, -4.3, 2.4], [6, -32, -4.1, 2.3]], hide=['water']),
        ]),
        (19, 'Ticket?', [
            # Kauppatori. The cut to the snow comes on the ninth beat, as soon as the passenger has dropped out of the picture, and the fine with the hit on the twelfth.
            kit.gag('ticket', 'tram', 13, [['asking', 3], ['searching', 1], ['windup', 2, .8], ['stunt', 3, None, 3.5], ['after', 3, 1.143], ['after', 2]], key='2-1', hour=13, season='winter', weather='clouds',
                    throw=dict(kind='snow', far=22, toward=[325, -20], up=4.2, fov=42, beside=8.5, below=3.4, leave=.78)),
            station('kaitaa', 2, 'Kaitaa', [[0, 24, -8, 4], [2, 23, -8, 4.1]], [[0, -16, -5, 5.7], [2, -18, -4.8, 5.8]], hide=['water']),
        ]),
        (23, 'Stations and stops', [
            platform('kauniainen', 2, stop('U-0', 'Kauniainen', -30), 17, [[0, 38, 4.4, 2.2], [2, 40, 4.3, 2.3]], [[0, 2, 0, 3.4], [2, 14, .6, 4]], line='U-0', sky=SUN, run=[[0, 12], [2, 17]]),
            station('niittykumpu', 1, 'Niittykumpu', [[0, 29, -7, 4.2], [1, 26, -7, 4.2]], [[0, -21, -7, 5.8], [1, -24, -7, 5.8]], hide=['water']),
            station('finnoo', 1, 'Finnoo', [[0, 31, -8.6, 4], [1, 28, -8.6, 4]], [[0, -17, -4, 5.6], [1, -20, -4, 5.6]], hide=['water']),
            station('koivusaari', 2, 'Koivusaari', [[0, 29, -14, 5], [2, 27.6, -14, 5]], [[0, -15, -6, 6.6], [2, -17, -5.4, 6.7]], hide=['water']),
            # Just after a shower.
            shot('sign', 4, '12-0', 41, 0, 16.9, 44, sky=sky('autumn', 'clouds', hour=[[0, 17.7]], air=.35, wet=1), warm=3, run=[[0, -34], [3, -2], [4, 0]], open=[[0, False]],
                 cam={'in': 'track', 'eye': [[0, 20, -8.4, 1.9], [4, 22, -8, 2]], 'look': [[0, 6, -4, 3], [1.6, 4, -3, 2.8], [4, 2, 0, 2.2]]}),
            # It walks back along the platform while the train comes in.
            platform('lentoasema', 2, 26284, 19, [[0, 66, 5, 2.2], [2, 69, 5.1, 2.1]], [[0, 2, 2.7, 3.3], [2, 10, 2.9, 3.4]], fov=60, sky=EVEN, run=[[0, 8], [2, 17]]),
            shot('kauppatori', 2, '2-0', stop('2-0', 'Kauppatori', -70), 10, 7.6, 46, sky=sky('summer', 'clear', hour=[[0, 4.9]], air=1), warm=3, cam=dict(eye=[[0, 32, -6, 2.4], [2, 21, -5.4, 2.1]], look=[[0, 3, 0, 2.4]])),
            # Over the tram at the zoo's stop to the water.
            shot('korkeasaari', 2, '12-0', zoo-11.6, 6, 19.6, 54, sky=sky('summer', 'clouds', hour=[[0, 21.95]]), warm=3,
                 cam={'in': 'track', 'eye': [[0, 32.9, 11.8, 5.1], [2, 28.9, 12.8, 6.2]], 'look': [[0, 7.2, -2.8, 2.2], [2, 6.2, -3.8, 2]]}),
            dict(name='mosaic', kind='tiles', frames=8*kit.BEAT, tiles=tiles()),
        ]),
        (29, 'City bikes', cycles.sequence()),
        (35, 'Night', [
            # The render of the first trailer: contact on the third beat, and the street lights up on the fifth.
            dict(name='wire', kind='render', frames=4*kit.BEAT, of=[]),
            # Dark, and most shops are still open.
            shot('lamps', 4, street['key'], street['s']+14, 8, 19.92, 48, sky=WET, warm=4, effect='power',
                 effectArgs=dict(centre=[round(rail('9-0', street['s'])[0]), round(rail('9-0', street['s'])[2])], rings=lamps, dark=.06),
                 cam=dict(eye=[[0, 27, 3.2, 3], [4, 20, 2.8, 2.6]], look=[[0, 2, 0, 2.4]])),
            ten('lightning', 4, 'f-3b'),
            ten('aurora', 4, 'f-7a-hush'),
            platform('pasila', 4, 47336, 9.5, [[0, 19, 3.1, 2.7], [4, 21, 3.1, 2.7]], [[0, 62, 6, 2.6], [4, 68, 6.2, 2.7]], 19.4, sky=WET, run=[[0, 10], [4, 14]]),
        ]),
        (40, 'A year in one drive', [cab('spring', 0, SPRING, 10), cab('summer', 1, SUN, 10), cab('autumn', 2, WET, 10), cab('winter', 3, SNOW, 10)]),
        (42, 'Flat out', [
            ten('wood', 2, 'f-y-rail-front'),
            # Later its windows pass as eleven flashes a second.
            ten('limes', 2, 'f-limes', .1),
            shot('meeting', 2, 'I-0', stop('I-0', 'Käpylä', -20), 16, 11.2, 58, sky=CLOUDS, run=[[0, -4], [2, 2.5]], cam={'in': 'track', 'eye': [[0, 44, -3.6, 2.8], [2, 42, -3.5, 2.7]], 'look': [[0, 4, 0, 2.5], [2, 16, 0, 2.5]]}),
            shot('sauna', 2, *IDLE, 21, 50, story='sauna-raft', sky=sky('summer', 'clear', hour=[[0, 21.55]]), warm=8, cam=dict(**WORLD, eye=[[0, 1272.4, 1.9, -874.6], [2, 1274.6, 2, -877.6]], look=[[0, 1283.6, 2.6, -887.4]])),
            shot('koff', 2, '2-0', stop('2-0', 'Kauppatori', 60), 7, 20.3, 38, sky=sky('summer', 'clear', hour=[[0, 21.95]]), stock='sparakoff', cam=dict(eye=[[0, 17, -5.2, 1.3], [2, 8, -4.4, 1.7]], look=[[0, 1, 0, 1.9]])),
            shot('pub', 2, '2-0', stop('2-0', 'Senaatintori', 30), 7, 20.5, 62, sky=sky('summer', 'clear', hour=[[0, 22.4]]), stock='sparakoff', view='saloon', seat=6, angle=[.5, -.04], pan=[-.22, 0]),
            station('doors', 1, 'Kalasatama', [[0, 11.06, 3.7, 2.2], [1, 11.06, 3.5, 2.2]], [[0, 11.06, 0, 2.1]], 17, 42, meet=dict(direction=0, station='Kalasatama', lead=1.2, stock='M300')),
            shot('brass', 1, *IDLE, 14, 50, story='brass-parade', sky=CLOUDS, warm=8, cam=dict(**WORLD, eye=[[0, 71.6, 3.8, 109], [1, 71, 3.7, 109.3]], look=[[0, 65.5, 3.3, 111.2]])),
            shot('steps', 1, '2-0', stop('2-0', 'Senaatintori', -96), .8, 12.2, 62, sky=sky('summer', 'clouds', hour=[[0, 17.6]]), cam=dict(**WORLD, eye=[[0, 318.5, 11.4, 99.6], [1, 318.5, 11.4, 99]], look=[[0, 324, 14, -10]])),
            shot('late', 1, '4-0', stop('4-0', 'Lasipalatsi', 60), 13, 19.92, 66, view='cab', angle=[0, 0], sky=WET),
            # Its last two beats melt into the map.
            shot('bridge', 14, '12-0', bridge, 14, 21.6, 56, tail=2*kit.BEAT, sky=sky('summer', 'clouds', hour=[[0, 21.95]], air=[[0, 1], [7, 1], [13, .2]], wind=.75), shade=dict(at=[*rail('12-0', bridge+90)], half=330), cam=dict(**WORLD, **up)),
        ]),
        (49.5, 'All of it', [
            # atlas.py follows the camera of the bridge for two beats and then goes its own way.
            dict(name='home', kind='render', frames=18*kit.BEAT, of=[]),
        ]),
    ]
    return rows


def midnight(after):
    """The bridge of the finale with the same camera on New Year's night, for stills.py. The film begins `after` seconds past midnight, and five seconds before it the tram sets off."""
    shot_ = next(s for *_, shots in board() for s in shots if s['name'] == 'bridge')
    path = [(0, *((x, z, y) for x, y, z in lens(shot_, 0)), shot_['fov'])]
    for i in range(65):
        path.append((5+i/4*28/60, *((x, z, y) for x, y, z in lens(shot_, i/4)), shot_['fov']))
    return dict(mode='drive', key=shot_['key'], at=shot_['s']-5*shot_['speed'], hour=(after-5)/3600, weather='clear', season='winter', view='exterior',
                seconds=14, speed=shot_['speed'], path=path, world=True, midnight=True)


# Shot, beat in it, beats, kind, text, small. No beats: as long as the shot.
WORDS = [
    ('rise', 0, 6, 'line', 'This is Helsinki.', ''),
    ('rise', 10, 6, 'line', 'You can get on.', ''),
    ('cabtrain', 0, 4, 'line', 'Drive', ''),
    ('seat', 0, 4, 'line', 'Ride', ''),
    ('walk', 0, 4, 'line', 'Walk', ''),
    ('cycle', 0, 4, 'line', 'Cycle', ''),
    ('borrow', 0, 4, 'fact', '542 city bike stations', ''),
    ('sign', 0, 4, 'line', 'Real departures and delays', ''),
    ('phone', 0, 6, 'line', 'On your phone too', ''),
    ('take', 0, 0, 'place', 'Helsinki Central', ''),
    ('compass', 0, 0, 'place', 'Rautatientori', ''),
    ('ticket', 0, 3, 'line', 'Matkalippu?', 'Ticket?'),
    ('ticket', 3, 3, 'line', 'No ticket', ''),
    *[(n, 0, 0, 'place', t, '') for n, t in dict(kaitaa='Kaitaa', kauniainen='Kauniainen', koivusaari='Koivusaari', lentoasema='Helsinki Airport', kauppatori='Kauppatori',
                                                korkeasaari='Korkeasaari', pasila='Pasila').items()],
    ('koff', 0, 4, 'line', 'Spårakoff', ''),
    ('home', 12, 6, 'end', '', ''),
]
# The 30-second cut: bar of its music, shot, first beat in it, beats.
SHORT = [
    (1, 'rise', 0, 16), (5, 'sea', 0, 4), (6, 'snowstorm', 0, 2), (6, 'banaani', 2, 2), (8, 'cycle', 0, 2), (8, 'walk', 0, 2),
    (11, 'niittykumpu', 0, 1), (11, 'finnoo', 0, 1), (11, 'mosaic', 0, 2), (18, 'ticket', 0, 3), (18, 'ticket', 5, 1), ('wind', 'ticket', 6, 4),
    (35, 'korkeasaari', 0, 2), (35, 'koff', 0, 2), (36, 'spring', 0, 1), (36, 'summer', 0, 1), (36, 'autumn', 0, 1), (36, 'winter', 0, 1), (39, 'bridge', 0, 8), ('up', 'bridge', 10, 4), ('home', 'home', 14, 4),
]
# Loud notes and hits of the tune, by bar, in beats. A cut on one of them, or on the beat of the drums, lands.
HITS = {13: [0, 1.5, 2.5, 3, 3.5], 19: [0, 2.75], 21: [2], 22: [0, 2], 23: [0, 1, 2, 3], 24: [0, 2], 25: [0, 2], 26: [0, 2], 27: [0, 1, 2, 3], 28: [0, 1, 2, 3], 45: [0, 1, 2, 3], 48: [0]}


def houses(x, z):
    tile = CITY/f'city/tiles/{int(x//192)}_{int(z//192)}.rc'
    return json.loads(gzip.open(tile).read())['buildings'] if tile.exists() else []


houses = lru_cache(400)(houses)


def inside(p):
    """The house whose walls hold this point."""
    x, y, z = p
    for b in houses(x, z):
        if b['id'] not in ROOFS and b['base']-1 < y < b['top']:
            for part in b.get('rings') or []:
                odd = False
                for ring in part:
                    for (ax, az), (bx, bz) in zip(ring, ring[1:]+ring[:1]):
                        odd ^= (az > z) != (bz > z) and x < ax+(z-az)/(bz-az)*(bx-ax)
                if odd:
                    return b.get('address') or b['id']


def lens(s, t):
    """Eye and aim in the world at a beat, or nothing where only the game knows."""
    cam = s.get('cam')
    if not cam or cam.get('in') in ('metro', 'work', 'plough', 'person', 'poster') or s.get('view'):
        return
    eye, look = between(cam['eye'], t), between(cam['look'], t)
    if cam.get('in') == 'world':
        return eye, look
    key, at = s['path'] if cam.get('in') == 'path' else (s['key'], s['s'])
    if not cam.get('in'):
        at += between(s['run'], t)[0] if s.get('run') else s['speed']*t*28/60
    return tuple(rail(key, at+v[0], v[1], v[2]) for v in (eye, look))


def check(rows):
    """Mistakes that need no picture."""
    faults, where, at = [], {}, 0
    for bar, part, shots in rows:
        if at != (bar-1)*4:
            faults.append(f'{part} starts at beat {at}, bar {bar} at {(bar-1)*4}')
        for grid in (s for s in shots if s['kind'] == 'tiles'):
            for cell in range(grid.get('columns', 2)**2):
                cursor = 0
                for beat, corner, tile in grid['tiles']:
                    if corner == cell:
                        if beat*kit.BEAT != cursor:
                            faults.append(f"{tile['name']} leaves a gap or overlaps another tile")
                        cursor += tile['frames']
                if cursor != grid['frames']:
                    faults.append(f"{grid['name']} cell {cell} ends at frame {cursor}")
        for s in [t for m in shots for t in (m, *(q[2] for q in m.get('tiles', [])))]:
            beats, tile = s['frames']/kit.BEAT, s['name'].startswith('t-')
            if not tile:
                where[s['name']] = at, beats
            hit = HITS.get(int(at//4)+1)
            if hit and not tile and at % 4 not in hit:
                faults.append(f"{s['name']} cuts at beat {at%4:g} of bar {int(at//4)+1}, the tune hits at {hit}")
            turns, last, stuck = [], None, set()
            for f in range(int(beats*10)+1):
                view = lens(s, f/10)
                if not view:
                    break
                (x, y, z), (u, v, w) = view
                house = inside((x, y, z))
                if house and s['name'] not in ('take', 'compass'):
                    stuck.add(house)
                flat = hypot(u-x, w-z)
                a = atan2(u-x, z-w)
                if last is not None and flat > 1.5*abs(v-y)/4:
                    turns.append(abs(degrees((a-last+pi) % (2*pi)-pi))*10*60/28)
                last = a
            if stuck:
                faults.append(f"{s['name']} stands in {', '.join(map(str, stuck))}")
            s['turn'] = round(max(turns), 0) if turns else None
            at += 0 if tile else beats
    if at != 212:
        faults.append(f'{at} beats, the music has 212')
    ends = 0, ''
    for name, b, n, kind, text, _ in sorted(WORDS, key=lambda w: where[w[0]][0]+w[1]):
        start = where[name][0]+b
        if kind not in ('black', 'end'):
            if start < ends[0]:
                faults.append(f'{text} comes before {ends[1]} is gone')
            ends = start+(n or where[name][1]), text
    if sum(r[3] for r in SHORT) != 64:
        faults.append(f'The short cut has {sum(r[3] for r in SHORT)} beats, its music 64')
    for bar, name, b, n in SHORT:
        if b+n > where[name][1]:
            faults.append(f'{name} is too short for the short cut')
    return faults, where


def film():
    """The shots in order and the captions. The grid holds shots of its own."""
    return [s for _, _, shots in board() for s in shots], WORDS


def short(rows):
    """The 30-second cut from the same clips, with the captions whose shots are in it."""
    clips, out, words = {r['name']: r for r in rows}, [], []
    for i, (_, name, first, beats) in enumerate(SHORT):
        mark = f'{name}-{i}'
        out.append(dict(clips[name], name=mark, file=name, skip=round(first*kit.BEAT)+clips[name].get('skip', 0), frames=round(beats*kit.BEAT)))
        for source, at, n, kind, text, small in WORDS:
            length = n or clips[name]['frames']/kit.BEAT
            start, end = max(at, first), min(at+length, first+beats)
            if source == name and end > start:
                words.append((mark, start-first, end-start, kind, text, small))
    return out, words


if __name__ == '__main__':
    CITY = Path(sys.argv[1]).resolve()
    ROWS = board()
    FAULTS, WHERE = check(ROWS)
    for BAR, PART, SHOTS in ROWS:
        print(f'\nBar {BAR}  {PART}')
        for S in SHOTS:
            AT, N = WHERE[S['name']]
            print(f"  {int(AT//4)+1:2}.{AT%4+1:<4g}{AT*28/60:6.2f} s  frame {round(AT*28):4}  {N:3g} beats  {S['name']:13}", '' if S.get('turn') is None else f"turns {S['turn']:.0f}°/s", ' '.join(f'"{w[4]}"' for w in WORDS if w[0] == S['name'] and w[4]))
    print('\n'+('\n'.join(FAULTS) or 'No mistakes found'))
