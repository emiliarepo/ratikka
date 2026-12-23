"""The trailer on its beat grid. Every camera move is written in beats."""
from math import atan2, cos, exp, hypot, pi, radians, sin

FPS = 60
BEAT = 28
BAR = 4*BEAT
WORLD = {'in': 'world'}
SUN = dict(season='summer', weather='clear')
CLOUDS = dict(season='summer', weather='clouds')


def shot(name, beats, key='12-0', s=0, speed=0, hour=12, fov=50, **kw):
    """Station and speed place the filmed tram. The camera follows keys of (beat, *values)."""
    frames = round(beats*BEAT)
    return dict(name=name, kind='stage', frames=frames, fps=FPS, seconds=frames/FPS, seed=7, key=key, s=s, speed=speed,
                hour=hour, fov=fov, **{'sky': SUN, 'warm': 3, **kw})


def gag(name, ride, index, phases, **kw):
    """The inspectors at work. Phases of (event, beats, rate), and a stunt fills its beats exactly."""
    return dict(name=name, kind='gag', ride=ride, index=index, phases=phases, frames=round(sum(p[1] for p in phases)*BEAT), fps=FPS, **{'seed': 7, **kw})


def station(name, beats, stop, eye, look, hour=12, fov=66, **kw):
    """Fly through a Metro station while a train stands there. Keys are metres ahead, right and up from the train."""
    return shot(name, beats, '15-0', 11600, 12, hour, fov, **{'warm': 1, 'meet': dict(direction=0, station=stop, lead=1), **kw},
                cam={'in': 'metro', 'eye': eye, 'look': look})


def platform(name, beats, s, speed, eye, look, hour=12.5, fov=66, cam={}, line='P-0', **kw):
    """Let a train run in while the camera moves over the tracks. Keys are metres past its first place, right and up."""
    return shot(name, beats, line, s, speed, hour, fov, cam={'in': 'track', 'eye': eye, 'look': look, **cam}, **kw)


def beside(name, beats, key, s, eye, look, hour, fov=60, cam={}, **kw):
    """Stand by any line while the timetable runs. Keys are metres along it, right and up."""
    return shot(name, beats, '15-0', 11600, 12, hour, fov, path=[key, s], cam={'in': 'path', 'eye': eye, 'look': look, **cam}, **kw)


def person(name, beats, aid, key, s, eye, look, hour=14.5, fov=40, **kw):
    """Walk beside somebody on the pavement. Keys are metres ahead, right and up from them."""
    return shot(name, beats, key, s, 0, hour, fov, scene='person', aid=aid, cam={'in': 'person', 'eye': eye, 'look': look}, **kw)


def rings(start, radii, q=.5):
    """A front that jumps out one ring on each beat."""
    keys = [start, 0]
    for i, r in enumerate(radii):
        keys += [start+i+q, r, start+i+1, r]
    return keys


def wait(name, beats, key, s, eye, look, pace, hour=12, fov=50, **kw):
    """Stand on the track until a tram rings. Keys are metres down the track, right and up from the player."""
    return dict(name=name, kind='wait', key=key, s=s, eye=eye, look=look, pace=pace, hour=hour, fov=fov,
                frames=round(beats*BEAT), fps=FPS, seed=7, **kw)


def part_of(shot, start, beats, name, **kw):
    """The same take from a later beat, so seasons can change under one camera."""
    late = start*BEAT/FPS
    cam = {k: [[b-start, *v] for b, *v in keys] if k in ('eye', 'look', 'fov', 'roll') else keys for k, keys in shot['cam'].items()}
    frames = round(beats*BEAT)
    return dict(shot, name=name, s=shot['s']+shot['speed']*late, hour=shot['hour']+late/3600, frames=frames, seconds=frames/FPS, cam=cam, **kw)


def orbit(name, beats, x, y, z, radius, height, a, b, **kw):
    """Circle a place between two compass bearings, for match cuts."""
    turn = [[beats*k/4, x+radius*sin(radians(a+(b-a)*k/4)), y+height, z-radius*cos(radians(a+(b-a)*k/4))] for k in range(5)]
    # An idle tram on the other side of the city keeps the clock.
    return shot(name, beats, '15-0', 11600, 12, cam=dict(**WORLD, eye=turn, look=[[0, x, y+height*.45, z]]), **kw)


def sketch(name, beats, play, place, hour, warm, eye, look, fov=44, **kw):
    """One of the scenes in src/life/sketches, `warm` seconds after it starts. Keys are in the scene's own metres."""
    x, y, z, yaw = place

    def world(keys):
        return [[b, round(x+u*cos(yaw)+w*sin(yaw), 2), round(y+up, 2), round(z-u*sin(yaw)+w*cos(yaw), 2)] for b, u, up, w in keys]
    return shot(name, beats, '15-0', 11600, 12, hour, fov, warm=warm, play=play, cam=dict(**WORLD, eye=world(eye), look=world(look)), **kw)


def between(keys, t):
    """Smooth through unevenly spaced keys without swinging past them, like the camera in live.ts."""
    if t <= keys[0][0] or t >= keys[-1][0]:
        return keys[0 if t <= keys[0][0] else -1][1:]
    i = next(k for k, key in enumerate(keys) if key[0] > t)-1
    a, b = keys[i], keys[i+1]
    h = b[0]-a[0]
    q = (t-a[0])/h

    def slope(k, c):
        if not 0 < k < len(keys)-1:
            return 0
        l, r = ((keys[j+1][c]-keys[j][c])/(keys[j+1][0]-keys[j][0]) for j in (k-1, k))
        return 0 if l*r <= 0 else 2*l*r/(l+r)
    return [(2*q**3-3*q*q+1)*a[c]+(3*q*q-2*q**3)*b[c]+h*((q**3-2*q*q+q)*slope(i, c)+(q**3-q*q)*slope(i+1, c)) for c in range(1, len(a))]


def soften(rows, width):
    """Mean over the neighbours, `width` rows wide on either side."""
    out = []
    for i in range(len(rows)):
        near = [(exp(-.5*(k/width)**2), rows[min(max(i+k, 0), len(rows)-1)]) for k in range(-int(4*width), int(4*width)+1)]
        out.append([sum(w*row[c] for w, row in near)/sum(w for w, _ in near) for c in range(len(rows[0]))])
    return out


def glide(keys, pace, corner=.13, turn=.7, reach=.6, rate=20):
    """Fly along `keys` in one sweep. `pace` pairs beats of the shot with beats of the keys. The path cuts its corners
    over `corner` beats, and the view goes from one direction to the next over `turn`, so it starts before the bend."""
    beats = [i/rate for i in range(round(pace[-1][0]*rate)+1)]
    path = soften([between(keys, between(pace, t)[0]) for t in beats], corner*rate)
    view, way, last = round(reach*rate), [], 0
    for i in range(len(path)):
        a, b = path[max(0, min(i, len(path)-1-view))], path[min(i+view, len(path)-1)]
        x, y, z = (q-p for p, q in zip(a, b))
        yaw = atan2(x, -z)
        last = yaw+2*pi*round((last-yaw)/(2*pi))
        way.append([last, atan2(y, hypot(x, z))])
    way = soften(way, turn*rate)
    eye = [[t, *(round(v, 3) for v in p)] for t, p in zip(beats, path)]
    look = [[t, round(p[0]+10*cos(b)*sin(a), 3), round(p[1]+10*sin(b), 3), round(p[2]-10*cos(b)*cos(a), 3)] for t, p, (a, b) in zip(beats, path, way)]
    return dict(eye=eye[::2], look=look[::2])


# Bars 1-6 end with the lights coming on, one ring of the city a beat.
OPENING = [
    # Low over the harbour into the sunset, over a tram on Market Square and the roofs to the cathedral.
    # The rings start at the square, so it is lit when the camera gets there.
    shot('power', 8, '2-0', 842, 9, 22.45, 58, sky=CLOUDS, warm=8, effect='power',
         effectArgs=dict(centre=[400, 235], rings=rings(0, [70, 110, 140, 170, 200, 222, 5000]), dark=.06),
         cam=dict(**WORLD, eye=[[0, 570, 3.2, 530], [2.4, 452, 3.4, 318], [3.7, 400, 3.6, 244], [4.3, 392, 15, 229], [5.1, 390, 36, 203], [6.4, 391, 37, 168], [8, 389, 29, 108]],
                  look=[[0, 330, 22, 20], [2.4, 350, 14, 130], [3.7, 390, 7.5, 190], [4.3, 370, 32, 90], [5.2, 340, 32, -6], [8, 328, 38, -6]],
                  roll=[[0, 0], [1.6, 8], [3.2, -7], [4.6, 4], [6.4, 0]], fov=[[0, 64], [3.2, 64], [5.4, 58], [6, 58], [8, 42]])),
]

# Bars 7-24. Two beats is a glance, four a look.
TOUR = [
    shot('drop', 4, '12-0', 4274, 13, 13, 42, warm=1,
         cam=dict(eye=[[0, 74, 36, -9], [2.2, 44, 13, 2.5], [4, 17, 4.2, 1.5]], look=[[0, 0, 0, 3], [2.2, 8, 0, 2.5], [4, 6, 0, 2.2]],
                  roll=[[0, -14], [2.4, 3], [4, 0]], fov=[[0, 60], [4, 46]], whip={'out': [70, 0]})),
    shot('valmet', 2, '4-0', 5560, 11, 14, 36, sky=CLOUDS, stock='valmet',
         cam=dict(eye=[[0, 33, -5, 1.6], [2, 17, -5, 1.4]], look=[[0, 4, 0, 2.2]], whip={'in': [-70, 0], 'out': [70, 0]})),
    shot('koff', 2, '2-0', 111, 7, 15, 38, stock='sparakoff',
         cam=dict(eye=[[0, 18, 5.4, 1.2], [2, 9, 4.6, 1.8]], look=[[0, 2, 0, 1.9]], whip={'in': [-70, 0], 'out': [70, 0]})),
    shot('pass', 2, '12-0', 4700, 15, 17.5, 60, sky=CLOUDS,
         cam={'in': 'track', 'eye': [[0, 20, 6.5, 1.1]], 'look': [[0, 4, 0, 2.2], [1.1, 20, 0, 2.2], [2, 40, -1, 2.4]]}),
    shot('seat', 2, '12-0', 4385, 12, 20.2, 62, view='saloon', seat=24, angle=[-2.45, .02], pan=[.35, -.02]),
    # Travellers step aboard through the open doors at noon.
    beside('central', 2, 'P-0', 42, [[0, 38, -3.2, 2.5], [2, 22, -3, 2.3]], [[0, 12, -1.5, 2], [2, -4, -1.6, 2]], 12.6, warm=6),
    # A Pendolino does not stop here.
    beside('pendolino', 4, 'N43-0b', 19354, [[0, 6, 8.6, 2.5], [4, 2, 8.4, 2.3]], [[0, -50, 0, 2.2], [1.4, -16, 0, 2.2], [4, 34, 0, 2.2]], 12.54, 62, passes=3.2),
    platform('kauniainen', 3, 15655, 17, [[0, 52, 3.3, 2.9], [3, 45, 3, 2.6]], [[0, 8, 0, 2.8], [3, 22, 0, 2.6]], line='U-0'),
    platform('tuomarila', 3, 18519, 17, [[0, 53, -4, 3], [3, 46, -3.6, 2.7]], [[0, 8, 0, 2.8], [3, 22, 0, 2.6]], line='U-0'),
    shot('metro', 2, '15-0', 11600, 12, 9.2, 46, meet=dict(direction=0, s=25800, lead=1),
         cam={'in': 'metro', 'eye': [[0, -50, -17, 20], [2, -34, -12, 11]], 'look': [[0, 20, 0, 2]], 'whip': {'in': [-60, 0]}}),
    # Three stations of the western Metro in one move.
    station('niittykumpu', 2, 'Niittykumpu', [[0, 32, -7, 4.2], [2, 14, -7, 4.2]], [[0, -18, -7, 5.8], [2, -36, -7, 5.8]], hide=['water']),
    station('finnoo', 2, 'Finnoo', [[0, -42, -8, 4.2], [2, -24, -8, 4.2]], [[0, 0, -8, 5.8], [2, 18, -8, 5.8]], hide=['water']),
    station('aalto', 2, 'Aalto-yliopisto', [[0, -42, -8, 4.2], [2, -24, -8, 4.2]], [[0, 0, -8, 6.4], [2, 18, -8, 6.4]], hide=['water']),
    # The page itself: a stop, the map, a tram on its way, and a seat in it.
    dict(name='board', kind='board', key='4-0', index=6, hour=14.2, season='summer', weather='clouds', frames=8*BEAT, fps=FPS, seed=7,
         cues=[[1.5, 'map'], [3.5, 'tram'], [5, 'ride']], turn=1.68),
    shot('cab', 2, '2-0', 560, 10, 16.3, 64, view='cab', angle=[.1, -.08], pan=[-.2, 0], pace=[[0, 1], [.8, 1.2], [2, 5]]),
    dict(name='shift', kind='drive', key='12-0', s=4300, speed=11, hour=16.2, season='summer', weather='clouds', frames=2*BEAT, fps=FPS, seed=7),
    person('faces', 2, '', '12-0', 260, [[0, 2.6, -.9, 1.62], [2, 1.7, -.8, 1.6]], [[0, 0, 0, 1.5]], fov=34),
    # Small scenes that anybody on foot may come across. The canoe is on a lawn.
    dict(name='street', kind='split', frames=4*BEAT, panels=[['tango', 0], ['gull', .5], ['canoe', 1], ['rave', 1.5]]),
    shot('brass', 2, '15-0', 11600, 12, 14, 50, sky=CLOUDS, warm=8,
         cam=dict(**WORLD, eye=[[0, 71.6, 3.8, 109], [2, 70.2, 3.7, 109.6]], look=[[0, 65.5, 3.3, 111.2]])),
    orbit('gables', 2, 85, 20, -4750, 85, 48, 20, 60),
    orbit('blocks', 2, -3483, 5, -3004, 110, 48, 45, 85),
    orbit('tower', 2, -5182, 32, -10285, 110, 38, 70, 110),
    orbit('dome', 2, 333, 12, -6, 120, 42, 95, 135),
    shot('rock', 2, '3-1', 2400, 8, 18.2, 52,
         cam=dict(**WORLD, eye=[[0, 3562, 3.6, -121], [2, 3568, 3.2, -127]], look=[[0, 3580, 4, -138]])),
    # Four in the afternoon is the busiest hour of the day on Ring I.
    shot('ring', 2, '15-0', 11600, 12, 16, 34, warm=8,
         cam=dict(**WORLD, eye=[[0, -4200, 24.5, -7219], [2, -4090, 21.5, -7218]], look=[[0, -4120, 18, -7219], [2, -4000, 17.2, -7219]], roll=[[0, 7], [2, -4]])),
    shot('pylon', 2, '12-0', 4050, 12, 17, 58,
         cam=dict(eye=[[0, 110, 30, 6], [1, 60, 24, 40], [2, 20, 18, 90]], look=[[0, 40, 0, 20], [2, 0, 0, 6]], roll=[[0, 0], [2, 18]])),
    shot('sauna', 2, '15-0', 11600, 12, 19.5, 54, sky=dict(season='summer', weather='clear'), warm=8,
         cam=dict(**WORLD, eye=[[0, 1275.7, 2.4, -879.4], [2, 1276.8, 2.1, -882.4]], look=[[0, 1283.6, 2.1, -887.4]])),
    # The city stops for the picture. Only the camera goes on.
    shot('photo', 4, '12-0', 4180, 13, 19.8, 46, sky=CLOUDS, pace=[[0, 1], [.9, 1], [1, 0], [3.2, 0], [4, 1]],
         cam=dict(eye=[[0, 26, 5.5, 2], [1, 24, 6, 2], [2, 16, 14, 4], [3, 0, 17, 7], [4, -22, 13, 11]], look=[[0, 6, 0, 2], [4, -10, 0, 2]], whip={'out': [70, 0]})),
]

# Bars 25-30. One ring or one trade a beat, two a beat in the last two bars.
BUILD = [
    shot('build', 24, '2-0', 790, 9, 14, 50, effect='build', warm=1,
         effectArgs=dict(centre=[300, 100], wide=70, landmarksFall=260,
                         terrain=rings(0, [160, 420, 900, 6000]), rails=rings(4, [500, 6000]), bridges=rings(5, [6000]),
                         buildings=rings(6, [130, 210, 300, 420, 640, 6000]), landmarks=rings(12, [900, 6000]),
                         trees=rings(14, [500, 6000]), stops=rings(16, [6000], .3), wires=rings(16.5, [600, 6000]),
                         objects=rings(17.5, [400, 6000]), fleet=rings(19, [6000], .3), people=rings(20, [6000], .3), shade=20),
         cam=dict(**WORLD, eye=[[0, 560, 60, 640], [6, 500, 95, 500], [12, 380, 75, 430], [17, 330, 55, 330], [20.5, 304, 38, 190], [22.4, 298, 31, 118], [24, 292, 15, 80]],
                  look=[[0, 300, 0, 100], [6, 290, 5, 90], [12, 310, 30, 20], [17, 305, 16, 40], [21, 305, 20, -10], [24, 312, 32, -20]],
                  roll=[[0, -8], [6, 0], [17, 5], [21, 0]])),
]

# Bars 27-34. One take from the square to the platform and through the door.
SQUARE = [[0, -300, 48, -150], [1.4, -308.5, 17, -114], [2.25, -317.2, 5.6, -93], [3, -317.45, 4.5, -84.5], [3.75, -317.45, 1.1, -76.4],
          # Round the pier and down the middle of the green escalator.
          [4.05, -317, .7, -74.7], [4.35, -315.3, .8, -74.4], [4.65, -313.1, 1, -73.7], [4.85, -311.9, 1.15, -71.6], [5.02, -310.9, 1, -70.85],
          [5.22, -309.1, 0, -71.1], [5.5, -306.6, -1.8, -71.2],
          [5.95, -303.4, -2.7, -67.8], [6.5, -300.7, -2.95, -62.4], [6.95, -301.6, -3, -60], [7.35, -304.6, -3, -59.65],
          # The middle belt runs two degrees off the grid, all the way down.
          [7.7, -308.5, -3.3, -59.42], [8, -314, -6.1, -59.14], [8.6, -323, -10.8, -58.69], [9.2, -332, -15.6, -58.23], [9.5, -336.5, -18.1, -58],
          [9.8, -341, -20.1, -57.77],
          # Through the open doorway beside the lift hall.
          [10.15, -345.3, -20.5, -57.1], [10.5, -347.1, -20.6, -55], [10.85, -346.95, -20.7, -52.3], [11.2, -346.7, -20.6, -49.7], [11.6, -344.2, -20.2, -47.9],
          # Above the passengers' heads, under the clock, in by the front door of the last car and along its aisle.
          [12.1, -333, -20.1, -47.9], [12.6, -322, -19.6, -47.2], [13.3, -309.5, -19.85, -46.7], [13.7, -305.9, -20.7, -45.75], [13.9, -305.4, -21, -45],
          [14.3, -304.5, -21.05, -43.86], [15, -298.6, -21.05, -43.82]]
DIVE = [
    shot('dive', 19, '15-0', 11600, 12, 12, 70, warm=1, hide=['water'], meet=dict(direction=0, station='Rautatientori', lead=7),
         cam=dict(**WORLD, **glide(SQUARE, [[0, 0], [3, 3], [9.2, 7.7], [11, 9.5], [15, 12], [19, 15]]))),
    # The question, the empty pockets and the verdict come before the stone.
    gag('curling', 'metro', 6, [['asking', 2], ['searching', 2], ['holding', 1], ['stunt', 8], ['after', 2, 2.1]], hour=12.5, season='autumn', weather='clear', seed=2),
    # They are here for the pigeon, but they saw the curling too.
    sketch('judges', 4, 'tuomarit', (748, 47.09, -15096, -.7), 13, 19.2, [[0, 1.9, 1.15, -6.3], [4, 1.4, 1, -5.6]], [[0, 0, .7, .6]], fov=42),
    station('kamppi', 2, 'Kamppi', [[0, -58, -5, 4], [2, -41, -8.5, 4.2]], [[0, -30, -9, 5], [2, -28, -12, 6.5]], hide=['water']),
    station('lauttasaari', 3, 'Lauttasaari', [[0, 32, -8, 4.6], [3, 8, -8, 4.2]], [[0, -16, -8, 7], [3, -40, -8, 6]], hide=['water']),
    station('kaitaa', 3, 'Kaitaa', [[0, -38, -8, 3.6], [3, -12, -9, 4.4]], [[0, 4, -7, 5.4], [3, 30, -4, 6]], hide=['water']),
    station('espoonlahti', 3, 'Espoonlahti', [[0, 32, -8, 2.2], [3, 8, -8, 4.8]], [[0, -16, -8, 5.6], [3, -40, -8, 6.4]], hide=['water']),
    station('matinkyla', 3, 'Matinkylä', [[0, -46, -10, 4.6], [3, -20, -7, 4.2]], [[0, -4, -8, 7], [3, 22, -8, 6.4]], hide=['water']),
    station('tapiola', 2, 'Tapiola', [[0, 27, -7, 4.2], [2, 11, -7, 4.2]], [[0, -23, -7, 6], [2, -39, -7, 6]], hide=['water']),
]

SNOW = dict(season='winter', weather='snow')
EVEN = dict(season='summer', weather='overcast')
RAIN = dict(season='autumn', weather='rain')
NIGHT = [
    # From the road beside the bridge, then under the warm roof.
    station('kalasatama', 2, 'Kalasatama', [[0, -43, 25.5, 3.2], [2, -14, 23.5, 3]], [[0, 4, 1, 4], [2, 24, 0, 4]], 19.7, 58, sky=RAIN),
    station('siilitie', 3, 'Siilitie', [[0, -36, -3.7, 4.2], [3, -8, -3.7, 4.2]], [[0, 0, -5, 4.4], [3, 28, -5, 3.8]], 22.3, sky=RAIN),
    station('koivusaari', 3, 'Koivusaari', [[0, -40, -14.5, 5], [3, -12, -14, 4.8]], [[0, 4, -8, 6.4], [3, 30, 0, 6.8]], hide=['water']),
    platform('aviapolis', 2, 24835, 18, [[0, 50, 6.6, 3], [2, 44, 6, 2.7]], [[0, 8, 0, 3.6], [2, 22, 0, 3]], sky=EVEN),
    # Three stations of the airport line. Under an even sky no sun falls through their roofs.
    platform('lentoasema', 3, 26280, 19, [[0, 37, 8.6, 2], [3, 64, 8, 2.3]], [[0, -6, 0, 3.2], [3, 34, 0, 3]], sky=EVEN),
    platform('kivisto', 2, 17905, 18, [[0, 62, 9, 4.4], [2, 54, 6.5, 3]], [[0, 10, 0, 3], [2, 30, 1, 3]], sky=EVEN),
    # Between two trains, then out from under the roof.
    platform('pasila', 3, 47336, 18, [[0, 8, 4.2, 2.7], [3, 33, 4.2, 2.7]], [[0, 60, 6, 2.6], [3, 90, 7, 3.2]], sky=EVEN),
    shot('ipasila', 2, '9-0', 7560, 8, 13, 56, sky=CLOUDS, cam=dict(eye=[[0, 29, 6, 2.6], [2, 18, 5, 2.1]], look=[[0, 0, 0, 3]])),
    # Banaani sets off on Monday at 23:43 and grinds the rails.
    shot('banaani', 2, '15-0', 11600, 12, 23.7222, 44, sky=RAIN, warm=6, scene='work',
         cam={'in': 'work', 'eye': [[0, 12, 3.6, 1.5], [2, 7, 3.1, .9]], 'look': [[0, 3, 0, 1.4], [2, 1, .3, .9]]}),
]

AVENUE = shot('avenue', 18, '4-0', 6880, 9, 12.2, 46,
              cam=dict(eye=[[0, 40, 2.6, 2.4], [6, 28, 3.4, 3.4], [10, 21, 2.4, 3], [18, 18.6, 2.6, 3.4]], look=[[0, 4, 0, 2.4]]))
SEASONS = [
    part_of(AVENUE, 0, 6.5, 'spring', sky=dict(season='spring', weather='clear')),
    part_of(AVENUE, 5.5, 5, 'summer', sky=SUN),
    part_of(AVENUE, 9.5, 5, 'autumn', sky=dict(season='autumn', weather='clear')),
    part_of(AVENUE, 13.5, 4.5, 'winter', sky=dict(season='winter', weather='clear')),
    # Planets of light in a Töölö yard.
    shot('planets', 2, '15-0', 11600, 12, 20.5, 52, sky=dict(season='winter', weather='clouds'), warm=5,
         cam=dict(**WORLD, eye=[[0, -2096, 22.8, -2461.5], [2, -2098.5, 22.8, -2464]], look=[[0, -2100, 23.7, -2474]])),
    shot('lucia', 4, '15-0', 11600, 12, 17.5, 27, sky=dict(season='winter', weather='clouds'), warm=8,
         cam=dict(**WORLD, eye=[[0, 341.5, 8.4, 59.6], [4, 340.2, 8.2, 60]], look=[[0, 331, 7.7, 62.4]])),
    # Lux Helsinki on a winter night: four works around town, a new one on each beat.
    dict(name='lux', kind='split', frames=4*BEAT, panels=[['orbit', 0], ['tide', 1], ['loom', 1.5], ['star', 2]]),
    gag('launch', 'tram', 15, [['asking', 3], ['windup', 1], ['stunt', 4], ['after', 3, 2.1]], key='10-0', hour=13, season='winter', weather='overcast'),
    shot('plough', 2, '4-0', 4000, 0, 11.5, 48, sky=SNOW, scene='plough',
         cam={'in': 'plough', 'eye': [[0, 9, 5.4, 1.7], [2, 6, 5, 2.3]], 'look': [[0, 0, .4, .9]]}),
    shot('snowtram', 3, '4-0', 4300, 9, 8.8, 46, sky=SNOW,
         cam=dict(eye=[[0, 40, 5, 2.2], [3, 24, 4.2, 2]], look=[[0, 6, 0, 2.6]])),
    dict(name='title', kind='title', season='winter', weather='clouds', hour=16.2, frames=4*BEAT, fps=FPS, seed=7),
]
END = [
    # The cathedral stays below the address.
    shot('home', 8, '2-0', 1000, 8, 16.1, 46, sky=dict(season='winter', weather='clear'),
         cam=dict(**WORLD, eye=[[0, 345, 104, 510], [8, 325, 76, 360]], look=[[0, 104, 157, 0], [8, 177, 104, 0]])),
]


def lux(name, beats, x, z, y, yaw, near=9):
    """A work of light with its audience in front, from the side it faces."""
    def at(ahead, right, up):
        return [round(x+sin(yaw)*ahead+cos(yaw)*right, 2), round(y+up, 2), round(z+cos(yaw)*ahead-sin(yaw)*right, 2)]
    return shot(name, beats, '15-0', 11600, 12, 19.5, 50, sky=dict(season='winter', weather='clouds'), warm=6,
                cam=dict(**WORLD, eye=[[0, *at(near+1.5, 3, 1.9)], [beats, *at(near, 1.6, 2)]], look=[[0, *at(0, 0, 2.9)]]))


PANELS = [
    sketch('tango', 4, 'tango', (2662, 10.4, -8144, .4), 17, 26.6, [[0, 1.2, 1.5, -5], [4, .8, 1.4, -4.2]], [[0, 0, 1.05, 0]]),
    sketch('gull', 3.5, 'lokki', (10822, 12.25, -4082, .9), 14, 7.7, [[0, 3.6, 1.3, 1.7], [3.5, 3.1, 1.2, 1.5]], [[0, .3, .8, -.4]], fov=46),
    sketch('canoe', 3, 'kanootti', (-15243.1, 25.18, 3280.7, 0), 14, 40.5, [[0, 7.8, 1.5, 5.4], [3, 7.3, 1.3, 4.8]], [[0, 3.4, .7, 1.6]]),
    shot('rave', 2.5, '15-0', 11600, 12, 20.4, 52, warm=5,
         cam=dict(**WORLD, eye=[[0, -307, 13, -1311], [2.5, -304, 12.1, -1316.2]], look=[[0, -304.5, 10, -1321], [2.5, -304, 10.6, -1323]])),
    lux('orbit', 4, 372.34, 261.87, 1.85, -1.46),
    lux('tide', 3, 1555.41, -934.86, 3.65, -3.11),
    lux('loom', 2.5, 1819.64, -2553.1, 2.4, -1.29),
    lux('star', 2, -8101, -591, 9.45, 1.21, near=11),
]
ORDER = dict(opening=OPENING, tour=TOUR, build=BUILD, dive=DIVE, night=NIGHT, seasons=SEASONS, end=END, panels=PANELS)
PARTS = list(ORDER)
SHOTS = {s['name']: dict(s, part=part) for part, rows in ORDER.items() for s in rows}
