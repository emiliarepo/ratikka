"""The trailer on its beat grid. Every camera move is written in beats."""
from math import cos, radians, sin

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
    return dict(name=name, kind='gag', ride=ride, index=index, phases=phases, frames=round(sum(p[1] for p in phases)*BEAT), fps=FPS, seed=7, **kw)


def rings(start, radii, q=.5):
    """A front that jumps out one ring on each beat."""
    keys = [start, 0]
    for i, r in enumerate(radii):
        keys += [start+i+q, r, start+i+1, r]
    return keys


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


# Bars 1-6 end with the lights coming on, one ring of the city a beat.
OPENING = [
    shot('power', 8, '12-0', 1000, 9, 23.4, 52, sky=dict(season='autumn', weather='clouds'), effect='power',
         effectArgs=dict(centre=[330, 101], rings=rings(0, [70, 150, 250, 380, 560, 900, 5000])),
         cam=dict(**WORLD, eye=[[0, 380, 34, 101], [8, 560, 120, 104]], look=[[0, 150, 4, 104], [8, 0, 0, 105]])),
]

# Bars 7-16. Two beats is a glance, four a look.
TOUR = [
    shot('drop', 4, '12-0', 4274, 13, 20.6, 42, sky=CLOUDS, warm=1,
         cam=dict(eye=[[0, 74, 36, -9], [2.2, 44, 13, 2.5], [4, 17, 4.2, 1.5]], look=[[0, 0, 0, 3], [2.2, 8, 0, 2.5], [4, 6, 0, 2.2]],
                  roll=[[0, -14], [2.4, 3], [4, 0]], fov=[[0, 60], [4, 46]], whip={'out': [70, 0]})),
    shot('valmet', 2, '4-0', 5560, 11, 14, 36, sky=CLOUDS, stock='valmet',
         cam=dict(eye=[[0, 33, -5, 1.6], [2, 17, -5, 1.4]], look=[[0, 4, 0, 2.2]], whip={'in': [-70, 0], 'out': [70, 0]})),
    shot('koff', 2, '2-0', 111, 7, 15, 38, stock='sparakoff',
         cam=dict(eye=[[0, 18, 5.4, 1.2], [2, 9, 4.6, 1.8]], look=[[0, 2, 0, 1.9]], whip={'in': [-70, 0], 'out': [70, 0]})),
    shot('pass', 2, '12-0', 4700, 15, 17.5, 60, sky=CLOUDS,
         cam={'in': 'track', 'eye': [[0, 20, 6.5, 1.1]], 'look': [[0, 4, 0, 2.2], [1.1, 20, 0, 2.2], [2, 40, -1, 2.4]]}),
    shot('metro', 2, '15-0', 11600, 12, 9.2, 46, meet=dict(direction=0, s=25800, lead=1),
         cam={'in': 'metro', 'eye': [[0, -50, -17, 20], [2, -34, -12, 11]], 'look': [[0, 20, 0, 2]], 'whip': {'in': [-60, 0]}}),
    shot('train', 2, 'P-0', 2380, 30, 13, 40,
         cam=dict(eye=[[0, 70, 9, 2.4], [2, 42, 8, 2]], look=[[0, 24, 0, 2.5]], whip={'out': [-80, 0]})),
    shot('cab', 2, '2-0', 560, 10, 16.3, 64, view='cab', angle=[.1, -.08], pan=[-.2, 0], pace=[[0, 1], [.8, 1.2], [2, 5]]),
    shot('seat', 2, '12-0', 4385, 12, 20.2, 62, view='saloon', seat=24, angle=[-2.45, .02], pan=[.35, -.02]),
    shot('doors', 2, '4-0', 1781, 0, 15.2, 46, doors=True,
         cam=dict(eye=[[0, 13, 5.5, 1.7], [2, 9, 4, 1.6]], look=[[0, 2, 1.2, 1.5]])),
    shot('balloon', 3, '15-0', 11600, 12, 14, 62, warm=5,
         cam=dict(**WORLD, eye=[[0, -565.5, 10.3, -507.5], [3, -558, 9.8, -507]], look=[[0, -552, 11.8, -498]])),
    shot('clover', 3, '15-0', 11600, 12, 16.6, 58, warm=8,
         cam=dict(**WORLD, eye=[[0, -5040, 78, -13520], [3, -4965, 58, -13550]], look=[[0, -4860, 30, -13680], [3, -4760, 30, -13730]],
                  roll=[[0, 16], [3, -10]])),
    dict(name='shift', kind='drive', key='12-0', s=4300, speed=11, hour=16.2, season='summer', weather='clouds', frames=2*BEAT, fps=FPS, seed=7),
    shot('pylon', 2, '12-0', 4050, 12, 17, 58,
         cam=dict(eye=[[0, 110, 30, 6], [1, 60, 24, 40], [2, 20, 18, 90]], look=[[0, 40, 0, 20], [2, 0, 0, 6]], roll=[[0, 0], [2, 18]])),
    orbit('gables', 1, 85, 20, -4750, 85, 48, 20, 45),
    orbit('blocks', 1, -3483, 5, -3004, 110, 48, 45, 70),
    orbit('tower', 1, -5182, 32, -10285, 110, 38, 70, 95),
    orbit('dome', 1, 333, 12, -6, 120, 42, 95, 120),
    shot('rock', 2, '3-1', 2400, 8, 18.2, 52,
         cam=dict(**WORLD, eye=[[0, 3562, 3.6, -121], [2, 3568, 3.2, -127]], look=[[0, 3580, 4, -138]])),
    # The city stops for the picture. Only the camera goes on.
    shot('photo', 4, '12-0', 4180, 13, 19.8, 46, sky=CLOUDS, pace=[[0, 1], [.9, 1], [1, 0], [3.2, 0], [4, 1]],
         cam=dict(eye=[[0, 26, 5.5, 2], [1, 24, 6, 2], [2, 16, 14, 4], [3, 0, 17, 7], [4, -22, 13, 11]], look=[[0, 6, 0, 2], [4, -10, 0, 2]], whip={'out': [70, 0]})),
]

# Bars 17-22. One ring or one trade a beat, two a beat in the last two bars.
BUILD = [
    shot('build', 24, '2-0', 790, 9, 14, 50, effect='build', warm=1,
         effectArgs=dict(centre=[300, 100], wide=70, landmarksFall=-260,
                         terrain=rings(0, [160, 420, 900, 6000]), rails=rings(4, [500, 6000]), bridges=rings(5, [6000]),
                         buildings=rings(6, [130, 210, 300, 420, 640, 6000]), landmarks=rings(12, [900, 6000]),
                         trees=rings(14, [500, 6000]), stops=rings(16, [6000], .3), wires=rings(16.5, [600, 6000]),
                         objects=rings(17.5, [400, 6000]), fleet=rings(19, [6000], .3), people=rings(20, [6000], .3), shade=20),
         cam=dict(**WORLD, eye=[[0, 560, 60, 640], [6, 500, 95, 500], [12, 380, 75, 430], [17, 330, 55, 330], [20.5, 304, 38, 190], [22.4, 298, 31, 118], [24, 292, 15, 80]],
                  look=[[0, 300, 0, 100], [6, 290, 5, 90], [12, 310, 30, 20], [17, 305, 16, 40], [21, 305, 20, -10], [24, 312, 32, -20]],
                  roll=[[0, -8], [6, 0], [17, 5], [21, 0]])),
]

# Bars 23-30. One take from the square to the platform and through the door.
SQUARE = [[0, -300, 48, -150], [1.4, -312, 17, -114], [2.2, -315.8, 6.9, -95], [3, -317, 4.6, -84.5], [3.8, -317, 1.1, -76.6],
          [4.3, -314.6, .8, -74.2], [4.9, -309.4, -.4, -71.6], [5.5, -303, -2.9, -69], [6.3, -298.5, -3.4, -63], [7, -301, -3.5, -58.9],
          [7.6, -309, -3.7, -58.7], [8, -314, -6.1, -58.6],
          [8.6, -323, -10.8, -58.2], [9.2, -332, -15.4, -57.8], [9.8, -341, -19.8, -57.4], [10.5, -348.5, -20.7, -54], [11.2, -345, -20.9, -48.4], [12.6, -322, -20.9, -46.6]]
DIVE = [
    shot('dive', 15, '15-0', 11600, 12, 12, 70, warm=1, hide=['water'], meet=dict(direction=0, station='Rautatientori', lead=5.6),
         cam=dict(**WORLD, eye=SQUARE+[[13.4, -314.2, -21, -46.4], [13.85, -311.2, -21.05, -45.2], [14.2, -310.7, -21.1, -43.9], [15, -306, -21.1, -43]], follow=.6)),
    shot('tunnel', 2, '15-0', 11600, 12, 12, 78, warm=1, hide=['water'], meet=dict(direction=0, s=25060), blur=[{'from': 0, 'to': 2, 'samples': 5}],
         cam={'in': 'metro', 'eye': [[0, 30, 0, 3], [2, 190, 0, 3]], 'look': [[0, 80, 0, 3], [2, 250, 0, 3]], 'whip': {'in': [80, 0]}}),
    shot('portal', 2, '15-0', 11600, 12, 12, 70, warm=1, hide=['water'], meet=dict(direction=0, s=25300),
         cam={'in': 'metro', 'eye': [[0, 60, 0, 3], [1, 200, 0, 5], [2, 330, -4, 26]], 'look': [[0, 120, 0, 3], [1, 290, 0, 4], [2, 520, 0, 8]]}),
    gag('curling', 'metro', 6, [['asking', 1], ['stunt', 8], ['after', 4, 2.1]], hour=12.5, season='autumn', weather='clear'),
]

SNOW = dict(season='winter', weather='snow')
RAIN = dict(season='autumn', weather='rain')
NIGHT = [
    shot('alex', 8, '4-0', 1640, 7, 23, 58, sky=RAIN, effect='lamps', effectArgs={'from': [205, 104], 'to': [-205, 116]},
         cam=dict(**WORLD, eye=[[0, 212, 7, 105], [8, 40, 4.6, 108]], look=[[0, 90, 8, 106], [8, -80, 8, 111]])),
    shot('mannerheim', 8, '4-0', 2150, 9, 23.1, 56, sky=RAIN, effect='lamps', effectArgs={'from': [-215, 118], 'to': [-560, -190], 'width': 30, 'gap': 6},
         cam=dict(eye=[[0, 46, 7, 9], [8, 26, 5, 3]], look=[[0, 0, 0, 2]])),
    shot('wetcab', 8, '4-0', 1300, 9, 23.2, 66, sky=RAIN, view='cab', angle=[0, -.02], pan=[0, .03], effect='lamps',
         effectArgs={'from': [560, 80], 'to': [-205, 112], 'width': 16}, pace=[[0, 1], [5, 1.2], [8, 3]]),
    shot('wetroad', 4, '15-0', 11600, 12, 20.3, 48, sky=RAIN, warm=8, meet=dict(direction=0, s=25800),
         cam={'in': 'metro', 'eye': [[0, 62, 25, 8], [4, 50, 23, 5]], 'look': [[0, 0, 16, 0]]}),
    shot('rave', 4, '15-0', 11600, 12, 23.3, 44, warm=5,
         cam=dict(**WORLD, eye=[[0, -320, 11.4, -1315], [4, -313.5, 11, -1321.5]], look=[[0, -306, 10, -1332]], whip={'in': [80, 0]})),
]

AVENUE = shot('avenue', 16, '4-0', 6880, 9, 12.2, 46,
              cam=dict(eye=[[0, 40, 2.6, 2.4], [6, 28, 3.4, 3.4], [10, 21, 2.4, 3], [16, 18.6, 2.6, 3.4]], look=[[0, 4, 0, 2.4]]))
SEASONS = [
    part_of(AVENUE, 0, 6.5, 'spring', sky=dict(season='spring', weather='clear')),
    part_of(AVENUE, 5.5, 5, 'summer', sky=SUN),
    part_of(AVENUE, 9.5, 5, 'autumn', sky=dict(season='autumn', weather='clear')),
    part_of(AVENUE, 13.5, 1.5, 'winter', sky=dict(season='winter', weather='clear')),
    gag('launch', 'tram', 14, [['windup', 1], ['stunt', 4], ['after', 4, 2.1]], key='10-0', hour=13, season='winter', weather='overcast'),
    shot('plough', 4, '4-0', 2600, 0, 11.5, 48, sky=SNOW, scene='plough',
         cam={'in': 'plough', 'eye': [[0, 11, 5.5, 1.5], [4, 5.5, 5, 2.4]], 'look': [[0, 0, .4, .9]]}),
    # The tram is 23 m short, which leaves the driver a good view of the sauna robe.
    shot('parked', 4, '12-0', 23, 0, 11.6, 50, sky=SNOW, scene='parked', warm=0, pace=[[0, 2]],
         cam={'in': 'track', 'eye': [[0, 37, -1, 1.9], [4, 33.5, -1.6, 1.6]], 'look': [[0, 25.5, 4, 1.2], [4, 24.5, 2, 1]]}),
]
END = [
    shot('home', 8, '2-0', 1000, 8, 17.2, 46, sky=dict(season='winter', weather='clear'),
         cam=dict(**WORLD, eye=[[0, 330, 70, 420], [8, 350, 110, 520]], look=[[0, 260, 78, 0], [8, 260, 112, 0]])),
]
ORDER = dict(opening=OPENING, tour=TOUR, build=BUILD, dive=DIVE, night=NIGHT, seasons=SEASONS, end=END)
PARTS = list(ORDER)
SHOTS = {s['name']: dict(s, part=part) for part, rows in ORDER.items() for s in rows}
