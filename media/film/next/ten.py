"""Stills of the next trailer: the shot list, and the lists that qa/studio.py takes.

.venv/bin/python media/film/next/ten.py CITY check [NAME...]              what stands in the way of a camera
.venv/bin/python media/film/next/ten.py CITY hand TOPIC COMMIT THREAD [NAME...]     hand cameras to the studio
`3.` as a name stands for every shot of part 3. Shots that need a moment of a ride go through stills.py.
.venv/bin/python media/film/next/ten.py CITY sheet FOLDER SHEET.jpg [NAME...]       one sheet with small labels
"""
import argparse
import json
from math import cos, hypot, pi, radians, sin
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent/'trailer'), str(HERE.parents[2])]
import cycles  # noqa: E402
import match_cut  # noqa: E402
import shots as kit  # noqa: E402
from qa.immersion import SCENES, fly  # noqa: E402
from qa.ride import RIDES, drive, glide, walk  # noqa: E402

WIDTH, HEIGHT = 960, 540


def tram(name, label, key, s, hour, weather='clear', season='summer', kind=None, sky=None, **match):
    """A hit of the countdown. Its camera comes from match_cut.py."""
    return dict(name=name, label=label, mode='tram', key=key, at=s, hour=hour, weather=weather, season=season, kind=kind, match=match, more=sky or {})


COUNT = [
    tram('n10a', '10 June noon, Parliament', '10-0', 1804, 12.5, side=-19),
    tram('n10b', '10 June noon, St John', '10-0', 560, 12.5),
    tram('n9a', '9 rain at night, Kallio church', '9-1', 4960, 22.8, 'rain', 'autumn', 'valmet'),
    tram('n9b', '9 rain at night, Central', '9-0', 3580, 22.8, 'rain', 'autumn', 'valmet'),
    tram('n8a', '8 October, Botanical garden', '8-0', 760, 15.5, 'clear', 'autumn'),
    tram('n8b', '8 October, Linnanmäki', '8-1', 4500, 15.5, 'clear', 'autumn'),
    tram('n7a', '7 morning fog, Cathedral', '7-0', 4108, 8.6, 'mist', 'autumn', 'valmet', side=-19),
    tram('n7b', '7 morning fog, Cathedral', '7-1', 7408, 8.6, 'mist', 'autumn', 'valmet', side=28),
    tram('n6a', '6 evening sun, Eiranranta', '6-1', 7860, 20, side=-19),
    tram('n6b', '6 evening sun, Pitkäsilta', '6-0', 3760, 20, side=28),
    tram('n5a', '5 grey rain, Uspenski', '5-0', 4900, 13, 'rain', 'autumn', side=-19),
    tram('n5b', '5 grey rain, Crusell bridge', '5-0', 980, 13, 'rain', 'autumn'),
    tram('n4a', '4 white night, Uspenski', '4-1', 7204, 22.7, 'clouds'),
    tram('n4b', '4 white night, Munkkiniemi', '4-1', 760, 22.7, 'clouds'),
    tram('n3a', '3 violet dusk, Kallio church', '3-1', 4216, 19.2, 'clear', 'autumn', 'valmet'),
    tram('n3b', '3 violet dusk, Kaivopuisto', '3-0', 420, 19.2, 'clear', 'autumn', 'valmet'),
    tram('n3c', '3 violet dusk, the sea at Olympiaranta', '3-0', 70, 19.2, 'clear', 'autumn', 'valmet'),
    tram('n3d', '3 violet dusk, Pitkäsilta', '3-0', 3950, 19.2, 'clear', 'autumn', 'valmet', side=28),
    tram('n2a', '2 heavy snow, Cathedral', '2-1', 5380, 12.5, 'snow', 'winter', side=-19),
    tram('n2b', '2 heavy snow, Kauppatori', '2-0', 840, 12.5, 'snow', 'winter'),
    tram('n1a', '1 blue January night, Parliament', '1-0', 2716, 17.0, 'clear', 'winter', 'valmet', side=-19),
    tram('n1b', '1 blue January night, Käpylä', '1-0', 9420, 17.0, 'clear', 'winter', 'valmet'),
]


LIGHT, METRO, TRAIN, BIKE, FOOT = 'light rail', 'Metro', 'commuter train', 'city bike', 'on foot'


def moment(name, label, ride, take, mode='tram', **more):
    """One second of a ride of qa/ride.py."""
    return dict(name=name, label=label, ride={**ride, **more}, take=take, mode=mode)


def still(name, label, view, mode='tram', **more):
    return dict(name=name, label=label, view={**view, **more}, mode=mode)


def recorded(name, label, shot, take, mode='tram'):
    """One beat of a shot of the recorder."""
    return dict(name=name, label=label, shot=shot, take=take, mode=mode)


def below(name, label, station, direction, past, view, hour, weather='clear', season='summer'):
    """Aboard a Metro train, `past` metres after it has left a station."""
    return dict(name=name, label=label, mode=METRO, below=dict(station=station, direction=direction, past=past, view=view, hour=hour, weather=weather, season=season))


def cycled(name, label, start, camera, hour, season='summer', weather='clear'):
    """A bicycle ride of cycles.py, from the handlebar without a `camera`."""
    return dict(name=name, label=label, mode=BIKE, cycle=cycles.ride('p-'+name, 4, start, camera, season, weather, hour), take=2)


def front(key, at, speed, hour, weather='clear', season='summer', side=1, half=14, reach=13, off=4.6, take=3, **more):
    """Stand beside the track while the front comes. At `take` it is `reach` metres from the eye. `half` is half the length of the vehicle."""
    nose = at+speed*take+half
    eye, aim = (nose+reach, side*off, 1.6), (nose-1, 0, 2.1)
    return glide(key, at, speed, hour, weather, season, take+1, [(0, eye, aim, 38), (take+1, eye, aim, 38)], **more)


def towards(ride, degrees):
    """The same place on foot, turned to the right by so many degrees."""
    (x, z), (u, w), a = ride['eye'], ride['aim'], radians(degrees)
    return dict(ride, aim=[x+(u-x)*cos(a)-(w-z)*sin(a), z+(u-x)*sin(a)+(w-z)*cos(a)])


def curling(key, stop, hour):
    """The tram is the stone and the next stop is the house. Stop, rings, sweepers and tram are all in the picture."""
    path = [(t, (stop+34, -6.5, 2.6), (stop-2, 0, 1.2), 44) for t in (0, 8)]
    return dict(glide(key, stop-62, 7, hour, 'clear', 'winter', 8, path, stock='x34'), word='curling')


def display(key, stop, side, close=False):
    """The screen of a stop, from across the track, in the last minute of the year. Its middle is 1.1 m before the mark."""
    eye, aim, fov = ((stop-.3, -2.5*side, 2.2), (stop-1.14, 3.4*side, 2.62), 12) if close else ((stop+2.5, -2.5*side, 2), (stop+.3, 3.2*side, 2.3), 27)
    if close == 2:
        # So close that the small clock can be read at a glance, with the head of whoever waits below it.
        # The game has no longer lens than 28 degrees, so the eye goes nearer.
        eye, aim, fov = (stop-.5, .2*side, 2.2), (stop-1.14, 3.4*side, 2.27), 28
    if close == 3:
        eye, aim, fov = (stop+.2, -.6*side, 2), (stop-1.14, 3.4*side, 2.15), 28
    if close == 4:
        # From the other side, so that the shop behind it is out of the picture.
        eye, aim, fov = (stop-2.4, -.6*side, 2), (stop-1, 3.4*side, 2.15), 28
    if close == 5:
        # From behind whoever waits, along the street.
        eye, aim, fov = (stop+2.2, .1*side, 2), (stop-1.1, 3.4*side, 2.2), 28
    path = [(t, eye, aim, fov) for t in (0, 6)]
    if close == 6:
        # Higher and further round, so that the name of the shop lies behind the screen.
        eye, aim, fov = (stop-3.1, -.45*side, 2.3), (stop-1.02, 3.4*side, 2.2), 28
        path = [(t, eye, aim, fov) for t in (0, 6)]
    return glide(key, stop-90, 2, SOON(-40), 'snow', 'winter', 6, path)


def metro(name, direction, beyond, eye, look, hour, beats=2, **more):
    """A Metro train in the open, so many metres beyond a station. Places are metres from its middle: ahead, right and up."""
    return kit.station(name, beats, None, [[0, *eye], [beats, *eye]], [[0, *look], [beats, *look]], hour, meet=dict(direction=direction, beyond=beyond), **more)


def platform(key, stop, eye, look, sky=kit.SUN, back=30):
    """A commuter train comes to a platform. Places are metres from `stop`: along, right and up."""
    at = lambda p: [[t, p[0]+back, *p[1:]] for t in (0, 2)]
    return kit.platform('p-'+key, 2, stop-back, 0 if back > 99 else 14, at(eye), at(look), line=key, sky=sky)


def koivusaari(s, h, d=0):
    """Metres from the head of the long escalator: outwards, up and across."""
    return -5017.32+.95*s+.315*d, .34+h, 725.4+.3127*s-.95*d


RAIN = dict(season='autumn', weather='rain')
# The first shot, past the signal post at 314 m before the tram stops: in front of it the blank back of its sign is in the picture.
HERO = dict(RIDES['hero'], path=[*RIDES['hero']['path'][:1], (6, (316.4, .3, .5), (287, .9, 1.6), 44), (9, (312.6, .9, .85), (289, 1.6, 1.7), 42),
                                 (13, (308, 5, 1.7), (288, 2, 1.8), 46), *RIDES['hero']['path'][4:]])
# Turned to the left, away from the mist over the open water.
LIGHTS = dict(RIDES['lights-bridge'], path=[(t, eye, (aim[0]-5, *aim[1:]), 54) for t, eye, aim, _ in RIDES['lights-bridge']['path']])
GREAT = dict(frost=True, aloft={'lights': 1, 'age': 150})
SOON = lambda t: (24+t/3600) % 24  # Seconds from midnight to an hour.
STATION = dict(key='12-0', at=245)
PARTS = [
    # 1 Wet stones
    moment('1a', 'Wet setts, headlamps come', RIDES['hero'], 2.5),
    moment('1b', 'The tram stops beside us', HERO, 9),
    moment('1d', 'The tram stops, a moment earlier', HERO, 7.6),
    still('1c', 'Doors open, warm light', SCENES['hero-doors']),
    # 2 Six ways to travel, one bar from the seat and one from outside. Fronts look left and right in turn.
    moment('2a-tram', 'Seat: the lime avenue in Munkkiniemi, June', RIDES['row-cab'], 6.7),
    moment('2e-tram', 'Seat: the lime avenue, a moment earlier', RIDES['row-cab'], 5.2),
    moment('2b-tram', 'Seat: up the long bridge', drive('12-0', 3450, 15.5, 'clouds', speed=12), 4),
    moment('2c-tram', 'Outside: Helsinginkatu, June', front('8-0', 1905, 9, 10.5, stock='x34'), 3),
    moment('2g-tram', 'Outside: Helsinginkatu, the tram is close', front('8-0', 1905, 9, 10.5, stock='x34'), 5.6),
    moment('2d-tram', 'Outside: Kruununhaka, June', front('7-1', 7330, 8, 17.5, side=-1), 1.8),
    moment('2f-tram', 'Outside: Kruununhaka, later', front('7-1', 7330, 8, 17.5, side=-1), 4.4),
    moment('2a-rail', 'Seat: line 15 through the wood at Viikinmäki', drive('15-0', 6180, 17, speed=14), 4, LIGHT),
    moment('2b-rail', 'Seat: line 15 beside the rock', drive('15-0', 15300, 10, speed=14), 4, LIGHT),
    moment('2c-rail', 'Outside: line 15 in the wood', front('15-0', 6270, 14, 17, side=-1, half=17), 3, LIGHT),
    moment('2d-rail', 'Outside: line 15 and the rock', front('15-0', 5290, 12, 10, side=-1, half=17), 3, LIGHT),
    below('2a-metro', 'Seat: out of the tunnel at Kalasatama', 'Sörnäinen', 0, 471, 'cab', 15),
    below('2b-metro', 'Seat: over the bridge towards the town', 'Kulosaari', 1, 967, 'cab', 19.8),
    recorded('2c-metro', 'Outside: the bridge at Kulosaari', metro('p-bridge', 1, ('Kulosaari', 1061), [104, 30, -5.5], [30, 0, 1], 19.8), 1, METRO),
    recorded('2d-metro', 'Outside: the front on the bridge', metro('p-front', 0, ('Kalasatama', 478), [68, 7, 1.2], [44, 0, 1.6], 15, fov=40), 1, METRO),
    moment('2a-train', 'Seat: at speed past another train, Malmi', drive('Z-1', 11080, 14.0553, speed=30), 3, TRAIN),
    moment('2b-train', 'Seat: two trains side by side at Ilmala', drive('R-0', 4239, 15.2736, speed=21), 3, TRAIN),
    moment('2c-train', 'Outside: the front at speed', front('R-0', 9000, 30, 17, half=38, reach=14, off=4, side=-1), 3.4, TRAIN),
    moment('2e-train', 'Outside: the front at speed, Pukinmäki', front('R-0', 8300, 30, 17, half=38, reach=14, off=4), 3.4, TRAIN),
    moment('2f-train', 'Outside: the front at speed, Tapanila', front('R-0', 11400, 30, 17, half=38, reach=14, off=4), 3.4, TRAIN),
    moment('2g-train', 'Outside: the violet K train at speed, Tapanila', front('K-0', 11392, 30, 17, half=38, reach=14, off=4), 3.4, TRAIN),
    moment('2h-train', 'Outside: the violet K train, from the other side', front('K-0', 11392, 30, 17, half=38, reach=14, off=4, side=-1), 3.4, TRAIN),
    still('2d-train', 'Outside: two trains by the bay, June', fly([-520, 2.6, -1029], [-385, 7, -1080], 28, 15.625, key='6-0', at=120), TRAIN),
    cycled('2a-bike', 'Handlebar: the shore at Hietaniemi', [-1880, 2, -89, -1.417], None, 20.3),
    cycled('2b-bike', 'Handlebar: the shore at Kaivopuisto', [780, 2, 1682.6, 1.079], None, 10),
    # In the morning the glitter of the sun lies beside the kerb stones: 4.5 flashes a second. In the evening the sun is behind the rider, and the day goes on in its order.
    cycled('2b-bike-2', 'Handlebar: the shore at Kaivopuisto, evening', [780, 2, 1682.6, 1.079], None, 19.2),
    cycled('2c-bike', 'Outside: Hietaniemi, evening', [-1880, 2, -89, -1.417], [1.2, 3.2, 1.2, 1], 20.3),
    cycled('2d-bike', 'Outside: Kaivopuisto, the sea behind', [780, 2, 1682.6, 1.079], [1.2, -3.2, 1.2, 1], 10),
    moment('2a-foot', 'Own feet: Helsinginkatu, morning', walk([700, -1962], [640, -1950], 7.2), 4, FOOT),
    moment('2b-foot', 'Own feet: to the Cathedral', walk([300, 40], [345, -30], 19.5), 3, FOOT),
    still('2c-foot', 'Outside: Senate Square, evening', SCENES['cathedral-noon'], FOOT, hour=20),
    moment('2d-foot', 'Outside: old fronts, Katajanokka', glide('4-1', 7350, 6, 20.2, 'clear', 'summer', 8, [(0, (7440, 5, 1.7), (7380, 1, 3.5), 58), (8, (7436, 5, 1.7), (7376, 1, 3.5), 58)]), 4, FOOT),
    # 3 Weather
    moment('3a', 'Gust front in the avenue', RIDES['storm-gust'], 5),
    moment('3b', 'The wall of rain from the cab', RIDES['storm-wall'], 4),
    moment('3c', 'Shop light on wet setts', walk([107.2, -266.4], [94, -240], 21.2, 'rain', 'autumn', still=True), 5),
    moment('3d', 'Kaivokatu, rain at night', glide('9-0', 3560, 6, 21.2, 'rain', 'autumn', 8, [(0, (3610, 4, 1.5), (3570, 0, 2), 50), (8, (3612, 4, 1.5), (3590, 0, 2), 50)], stock='x34'), 4),
    moment('3e', 'Rain down the window', RIDES['saloon-rain'], 6),
    # Without the other tram behind the glass: the lights of the evening in the drops.
    moment('3m', 'Rain down the window, evening', RIDES['saloon-rain'], 11, hour=21.2),
    moment('3n', 'Rain down the window, later in the evening', RIDES['saloon-rain'], 14, hour=21.2),
    moment('3f', 'The cloud over the sea', glide('12-0', 3500, 10, 18.7, 'clear', 'summer', 10, [(0, (3560, 30, 12), (3680, -10, 14), 60), (10, (3560, 30, 12), (3700, -10, 14), 60)], storm=190), 6),
    # The curtain of rain under this cloud ends in a sharp edge at the left. Here it lies outside the picture or behind more cloud.
    moment('3o', 'The cloud over the sea, nearer', glide('12-0', 3500, 10, 18.7, 'clear', 'summer', 10, [(0, (3560, 30, 12), (3680, -10, 14), 60), (10, (3560, 30, 12), (3700, -10, 14), 60)], storm=215), 7),
    moment('3r', 'The cloud over the sea, a little nearer still', glide('12-0', 3500, 10, 18.7, 'clear', 'summer', 10, [(0, (3560, 30, 12), (3680, -10, 14), 60), (10, (3560, 30, 12), (3700, -10, 14), 60)], storm=222), 7),
    moment('3p', 'The cloud over the sea, above the bridge', glide('12-0', 3500, 10, 18.7, 'clear', 'summer', 10, [(0, (3560, 30, 12), (3680, -10, 14), 60), (10, (3560, 30, 12), (3700, -10, 14), 60)], storm=240), 7),
    moment('3q', 'The cloud over the sea, turned to the pylon', glide('12-0', 3500, 10, 18.7, 'clear', 'summer', 10, [(0, (3560, 30, 12), (3690, 8, 16), 60), (10, (3560, 30, 12), (3710, 8, 16), 60)], storm=190), 7),
    moment('3g', 'Rainbow from the bridge', RIDES['storm-bow'], 4),
    moment('3h', 'Rainbow over the bridge', glide('12-0', 3680, 10, 18.7, 'clear', 'summer', 10, [(0, (3640, 36, 2), (3760, 0, 12), 62), (10, (3640, 36, 2), (3780, 0, 12), 62)], storm=412, wet=1), 5),
    below('3i-metro', 'The Metro in the rain, bridge', 'Kalasatama', 0, 300, 'cab', 17.2, 'rain', 'autumn'),
    recorded('3j-metro', 'Grey rain on the Metro bridge', metro('p-rain', 0, ('Kalasatama', 478), [90, 24, -4], [34, 0, 1], 13, sky=RAIN), 1, METRO),
    moment('3k', 'Wipers, on the beat', drive('9-0', 3300, 16, 'rain', 'autumn', speed=8, stock='x34'), 4),
    # 4 Stations
    still('4a-central', 'Entrance hall', fly([-247.79, 6.4, -104.42], [-249.36, 8, -134.48], 72, 13, **STATION), FOOT),
    still('4b-central', 'The long hall', fly([-217.9, 5.8, -145.73], [-282.3, 6.6, -142.18], 66, 13, **STATION), FOOT),
    still('4c-central', 'West wing hallway', fly([-297.26, 5.85, -175.55], [-299.17, 5.6, -220.01], 68, 13, **STATION), FOOT),
    still('4d-central', 'West wing hallway, north end', fly([-300.11, 5.85, -226.57], [-301.05, 5.75, -259.96], 68, 13, **STATION), FOOT),
    still('4e-central', 'East restaurant', fly([-234.5, 5.95, -116.43], [-218.48, 5.9, -128.08], 70, 13, **STATION), FOOT),
    still('4f-central', 'West restaurant', fly([-262.22, 5.95, -114.19], [-282.35, 6, -123.75], 70, 13, **STATION), FOOT),
    still('4g-central', 'Tunnel under the tracks', fly([-296.28, 2.01, -295.26], [-286.54, 1.6, -319.8], 62, 13, 'clear', 'winter', **STATION), FOOT),
    still('4h-central', 'Tunnel, the other way', fly([-286.54, 2.01, -319.8], [-296.28, 1.6, -295.26], 62, 13, 'clear', 'winter', **STATION), FOOT),
    *[recorded(name, label, kit.shot('p-'+name, 2, '15-0', 11600, 12, 12, 70, warm=2, hide=['water'], cam=dict(**kit.WORLD, eye=[[0, *eye], [2, *eye]], look=[[0, *look], [2, *look]])), 1, METRO) for name, label, eye, look in [
        ('4a-deep', 'Koivusaari, top of the long escalator', koivusaari(2, 1.8), koivusaari(-35, -17)),
        ('4b-deep', 'Koivusaari, half-way down', koivusaari(-20, -9.3), koivusaari(-54, -28)),
        ('4c-deep', 'Helsingin yliopisto, top of the escalator', (90.3, 1.5, -206), (102, -15, -230)),
        ('4d-deep', 'Helsingin yliopisto, on the way down', (95.7, -5, -217.2), (107, -21.5, -240.5))]],
    *[recorded(name, stop, kit.station('p-'+name, 2, stop, [[0, *eye], [2, eye[0]-6, *eye[1:]]], [[0, *look], [2, look[0]-6, *look[1:]]], hide=hide), 1, METRO) for name, stop, eye, look, hide in [
        ('4e-deep', 'Helsingin yliopisto', (26, -5.4, 3), (-20, -4, 3.4), ['water']),
        ('4f-deep', 'Koivusaari', (30, -8, 4.2), (-20, -6, 5.4), ['water']),
        ('4a-east', 'Rastila', (24, -4.4, 2.8), (-20, -3, 3), []),
        ('4b-east', 'Myllypuro', (30, -5, 3.2), (-20, -3, 3.4), []),
        ('4a-west', 'Keilaniemi', (30, -8, 4.2), (-20, -6, 5.4), ['water']),
        ('4b-west', 'Soukka', (30, -8, 4.2), (-20, -6, 5.4), ['water'])]],
    recorded('4a-airport', 'Lentoasema, a train comes in', platform('I-0', 24003, [38, 5, 2.2], [0, 1, 3.4]), 1, TRAIN),
    recorded('4b-airport', 'Lentoasema, along the rock', platform('I-0', 24003, [-24, 6.5, 3.6], [50, 2, 3.6]), 1, TRAIN),
    recorded('4a-suburb', 'Tapanila, autumn rain', platform('I-0', 12091, [38, 4.6, 2.2], [0, 0, 3], RAIN), 1, TRAIN),
    recorded('4b-suburb', 'Puistola, autumn rain', platform('I-0', 13673, [38, 4.6, 2.2], [0, 0, 3], RAIN), 1, TRAIN),
    recorded('4c-suburb', 'Louhela, nobody moves: the dead stop', platform('I-0', 37433, [30, 5.2, 2], [-20, 4.4, 2], RAIN, back=420), 1, TRAIN),
    # 5 October
    moment('5a', 'The avenue in gold', RIDES['row-october'], 7),
    moment('5b', 'The avenue from the cab', drive('4-1', 760, 14.5, 'clear', 'autumn', speed=10), 6),
    # Slower, because at 36 km/h the sunlit crowns rush past the side windows as 4.5 flashes a second.
    moment('5b-2', 'The avenue from the cab, slower', drive('4-1', 780, 14.5, 'clear', 'autumn', speed=6), 6),
    moment('5c', 'The sea from a seat', drive('12-0', 3500, 16.2, 'clouds', 'autumn', 'saloon', speed=12), 5),
    moment('5d', 'The pub tram in a snowstorm', glide('2-0', 1120, 5, 14, 'overcast', 'winter', 10, [(0, (1164, 4.4, 1.6), (1130, 0, 1.9), 46), (10, (1172, 4.4, 1.6), (1150, 0, 1.9), 46)], stock='sparakoff', blizzard=220), 5),
    moment('5e', 'The pub tram in a snowstorm, Kauppatori', glide('2-0', 800, 5, 14, 'overcast', 'winter', 10, [(0, (846, -4.6, 1.6), (810, 0, 1.9), 46), (10, (850, -4.6, 1.6), (825, 0, 1.9), 46)], stock='sparakoff', blizzard=220), 5),
    cycled('5f-bike', 'The bay in October', [-588, 2.83, -603.6, 1.521], [1.2, -3.2, 1.2, 1], 15.5, 'autumn'),
    still('5g-train', 'Two trains by the bay, October', fly([-520, 2.6, -1029], [-385, 7, -1080], 28, 15.625, season='autumn', key='6-0', at=120), TRAIN),
    moment('5h-curling', 'The inspectors curl, Kauppatori', curling('2-0', 787, 14), 6),
    moment('5i-curling', 'The inspectors curl, Korkeasaari', curling('12-0', 2902, 17.5), 6),
    # 6 Winter
    moment('6a', 'First flakes', walk([-1070, -1392], [-1052, -1330], 14, 'overcast', 'winter', still=True, blizzard=45), 5),
    moment('6b', 'Blizzard from the cab', RIDES['blizzard-cab-220'], 5),
    moment('6c', 'A tram through the storm', glide('12-1', 1370, 10, 14, 'overcast', 'winter', 8, [(0, (1428, 9.3, 1.7), (1396, 0, 1.2), 46), (4.6, (1428, 9.3, 1.7), (1424, .8, 1.2), 56), (8, (1428, 9.3, 1.7), (1450, .5, 1.2), 56)], blizzard=340), 3.6),
    still('6d', 'January noon', SCENES['corner-winter']),
    moment('6e', 'January noon, Helsinginkatu', walk([700, -1962], [640, -1950], 12.2, season='winter'), 4),
    moment('6f', 'Frost on the window', drive('12-0', 3300, 10.2, 'clear', 'winter', 'saloon', speed=8, frost=True), 5),
    # Between two poles and a railing there are 13 clear metres. At this speed they last for four oom-pahs.
    moment('6f-2', 'Frost on the window, slower', drive('12-0', 3325.5, 10.2, 'clear', 'winter', 'saloon', speed=4.5, frost=True), 2.5),
    moment('6g', 'Breath at dawn', glide('12-0', 240, 7, 9.1, 'clear', 'winter', 12, [(0, (291, 6.4, 1.65), (300, 2.6, 1.5), 40), (12, (291, 6.4, 1.65), (300, 2.6, 1.5), 40)], frost=True), 6),
    moment('6h-train', 'A train through the blizzard', front('K-0', 8992, 24, 14, 'overcast', 'winter', half=38, reach=22, off=6.5, blizzard=220), 3, TRAIN),
    recorded('6i-metro', 'The Metro over the ice', metro('p-ice', 1, ('Kulosaari', 1061), [104, 30, -5.5], [30, 0, 1], 11.5, sky=dict(season='winter', weather='clear')), 1, METRO),
    # 7 Hush
    moment('7a-hush', 'Northern lights over the bridge', LIGHTS, 9),
    moment('7b-hush', 'Northern lights from the cab', drive('12-0', 3600, 23.7, 'clear', 'winter', speed=10, **GREAT), 4),
    still('7c-hush', 'The town under snow, 23:59', SCENES['roofs'], hour=23.985, season='winter'),
    moment('7d-hush', '23:59 at Korkeasaari', display('12-0', 2902, 1), 2),
    moment('7f-hush', '23:59 at Korkeasaari, close', display('12-0', 2902, 1, True), 2),
    moment('7g-hush', '23:59 at Kaisaniemenkatu, close', display('12-0', 295, 1, True), 2),
    moment('7h-hush', '23:59 at Kaisaniemenkatu, the clock', display('12-0', 295, 1, 2), 2),
    moment('7j-hush', '23:59 at Kaisaniemenkatu, the clock, one step back', display('12-0', 295, 1, 3), 2),
    moment('7k-hush', '23:59, the clock from the other side, no shop', display('12-0', 295, 1, 4), 2),
    moment('7l-hush', '23:59, the clock from behind the one who waits', display('12-0', 295, 1, 5), 2),
    moment('7m-hush', '23:59, the clock, the shop behind it', display('12-0', 295, 1, 6), 2),
    moment('7i-hush', '23:59 at Korkeasaari, the clock', display('12-0', 2902, 1, 2), 2),
    moment('7e-hush', '23:59 at Kaisaniemenkatu', display('12-0', 295, 1), 2),
    # 9 Midnight
    moment('9a-fire', 'Bridge, the first wall', RIDES['midnight-bridge'], 14),
    moment('9b-fire', 'Bridge, in the gold', RIDES['midnight-crown'], 16.5),
    moment('9c-fire', 'Snowy street, people from behind', RIDES['midnight-people'], 5),
    moment('9h-fire', 'Two people from behind, the rockets over them', towards(RIDES['midnight-people'], -22), 5, up=.17),
    moment('9i-fire', 'Two people from behind, two seconds later', towards(RIDES['midnight-people'], -16), 7, up=.22),
    moment('9g-fire', 'Snowy street, looking higher', RIDES['midnight-people'], 7, up=.36),
    still('9d-fire', 'Above the roofs', SCENES['roofs'], hour=SOON(24), season='winter', midnight=True),
    moment('9e-fire', 'The gold in the water', glide('12-1', 3300, 9, SOON(50), 'clear', 'winter', 16, [(0, (3420, 60, -12), (3600, 0, 24), 66), (16, (3420, 60, -12), (3600, 0, 24), 66)], midnight=True), 12.5),
    moment('9f-train', 'Rockets from a commuter train, Töölönlahti', drive('K-1', 20700, SOON(44), 'clear', 'winter', speed=10, midnight=True), 14, TRAIN),
]
def through(beats=12, slow=2.6, calm=4):
    """From the arch of Helsinki Central through the great hall on to the stairs to the Metro: keys of the eye and of the look, in
    the city. Places are those of hall-plan.ts, across and along. The pace is even and eases down to `calm` metres a second in the
    last `slow` beats, as on the escalator of the next shot. The long hall stays out: its black window bars on white count as 12
    flashes a second when the camera flies past them."""
    places = [(-47.5, -45, 6.1), (-47.5, -42.5, 6.1), (-47.5, -37.2, 6.15), (-47.5, -31, 6.5), (-47.6, -25, 6.65), (-48.5, -20, 6.6), (-49.7, -15.5, 6.5), (-50.2, -13, 6.15), (-50.2, -5, 1.65)]
    marks = [0]
    for a, b in zip(places, places[1:]):
        marks.append(marks[-1]+hypot(*(q-p for p, q in zip(a, b))))
    first, goal = marks[1], marks[-2]+2.2
    # Looks: share of the way, turn to the right of north, tilt up, in degrees.
    looks = [(-1, 180, 6), (0, 180, 6), (.4, 180, 9), (.56, 180, 5), (.94, 180, -32.5), (2, 180, -32.5)]

    def along(pace):
        """The way at each eighth of a beat, from half a beat before the first to half a beat after the last."""
        way, out = first-pace*28/60/2, []
        for i in range(-4, beats*8+5):
            out.append((i/8, way))
            way += (pace+(calm-pace)*min(1, max(0, (i/8-beats+slow)/slow)))*28/60/8
        return out
    low, high = 1, 20
    for _ in range(40):
        pace = (low+high)/2
        low, high = (pace, high) if dict(along(pace))[beats] < goal else (low, pace)

    def at(way):
        k = next(k for k in range(1, len(marks)) if way <= marks[k] or k == len(marks)-1)
        q = (way-marks[k-1])/(marks[k]-marks[k-1])
        return [x+(y-x)*q for x, y in zip(places[k-1], places[k])]
    eye, look = [], []
    for beat, way in along(low)[::2]:
        u, v, y = at(way)
        x, z = -200+u*.9988+v*.0499, -100-u*.0499+v*.9988
        yaw, tilt = (radians(a) for a in kit.between(looks, (way-first)/(goal-first)))
        yaw -= .05
        eye.append([beat, x, y, z])
        look.append([beat, x+10*cos(tilt)*sin(yaw), y+10*sin(tilt), z-10*cos(tilt)*cos(yaw)])
    return eye, look, low


def hall(beats=12, way=21, up=.95, first=-42.5):
    """The first `way` metres of through(), at one pace until it eases down in the last three beats."""
    eye, look = [], []
    steps = [(i/8, min(1, max(.25, (beats-i/8)/3))) for i in range(-4, beats*8+5)]
    whole, gone = sum(p for b, p in steps if 0 <= b < beats), -sum(p for b, p in steps if b < 0)
    for i, (beat, pace) in enumerate(steps):
        share = gone/whole
        u, v, y = -47.5, first+way*share, 6.1+up+.45*min(1, max(0, (first+42.5+way*share)/21))
        x, z = -200+u*.9988+v*.0499, -100-u*.0499+v*.9988
        yaw, tilt = radians(180)-.05, radians(4)
        if not i % 2:
            eye.append([beat, x, y, z])
            look.append([beat, x+10*cos(tilt)*sin(yaw), y+10*sin(tilt), z-10*cos(tilt)*cos(yaw)])
        gone += pace
    return eye, look


def travel(name, label, beats, eye, look, fov, mode, hz=15, key='15-0', s=11600, **more):
    """A shot of the recorder, filmed whole in the city."""
    return dict(name=name, label=label, mode=mode, film=True, hz=hz, take=beats,
                shot=kit.shot('p-'+name, beats, key, s, 12 if key == '15-0' else 0, 13, fov, **{'warm': 2, **more}, cam=dict(**kit.WORLD, eye=eye, look=look)))


# One summer day passes over the six ways: each a little later than the one before, from sunrise to dusk.
ROWS = dict(pressure=1013, damp=[.4, .84, .35], wind=[4, 9, 22], front=30)
DAY = [
    moment('y-tram-seat', 'Seat: the lime avenue at sunrise', RIDES['row-cab'], 5.2, hour=5.6),
    moment('y-tram-front', 'Outside: Kruununhaka, early', front('7-1', 7330, 8, 6.2, side=-1, air=ROWS), 3.6),
    moment('y-rail-seat', 'Seat: line 15 in the wood, morning', drive('15-0', 6180, 7.4, speed=14), 4, LIGHT),
    moment('y-rail-front', 'Outside: line 15 in the wood, morning', front('15-0', 6270, 14, 7.4, side=-1, half=17, air=ROWS), 2.7, LIGHT),
    below('y-metro-seat', 'Seat: over the bridge at noon', 'Kulosaari', 1, 967, 'cab', 13),
    moment('y-train-front', 'Outside: the K train, late afternoon', front('K-0', 11392, 30, 18.8, half=38, reach=14, off=4), 3.4, TRAIN),
    moment('y-train-front-2', 'Outside: the K train, evening', front('K-0', 11392, 30, 20.6, half=38, reach=14, off=4, side=-1), 3.4, TRAIN),
    moment('y-foot-seat', 'Own feet: to the Cathedral, rows of clouds at dusk', walk([318, 48], [345, -56], 18.75, 'clouds', 'autumn', air=ROWS), 3, FOOT),
    moment('y-foot-seat-2', 'Own feet: to the Cathedral, June night', walk([318, 48], [345, -56], 21.9, 'clouds', air=ROWS), 3, FOOT),
    still('y-foot-out', 'Outside: Senate Square, rows of clouds at dusk', fly([315, 1.65, 50], [345, 32, -56], 58, 18.75, 'clouds', 'autumn', air=ROWS), FOOT),
    still('y-foot-out-2', 'Outside: Senate Square, June night', fly([315, 1.65, 50], [345, 32, -56], 58, 21.9, 'clouds', air=ROWS), FOOT),
]
# Places that others found while they worked on light, trees and sky, with a tram of our own in them.
FROST = dict(pressure=1028, damp=[.5, .3, .42], wind=[5, 9, 24], front=36)
STOP = dict(key='8-0', at=1886, open=True, stock='x34')
FINDS = [
    still('x-kallio-dawn', 'Kallio before sunrise, October', fly([448, 1.7, -1908], [395, 13, -1962], 62, 6.5, 'clear', 'autumn', **STOP)),
    still('x-october-tram', 'October crowns over a tram', fly([448, 1.7, -1908], [412, 17, -1947], 62, 14, 'clear', 'autumn', **STOP)),
    still('x-october-low', 'October crowns, low sun', fly([448, 1.7, -1908], [412, 17, -1947], 62, 16.8, 'clear', 'autumn', **STOP)),
    still('x-wet-stop', 'The wet stop, two trams', SCENES['hero-still']),
    still('x-front-sea', 'A front over the sea', fly([445, 1.7, 1728], [400, 22, 1800], 62, 16, 'clouds', front=11000, air=dict(pressure=1008, damp=[.5, .5, .7], wind=[7, 14, 28], front=-6)), FOOT),
    still('x-sea-evening', 'Evening sky over the sea', fly([445, 1.7, 1728], [400, 22, 1800], 62, 21.3, 'clouds'), FOOT),
    still('x-january-rails', 'Helsinginkatu, January, low sun', fly([700, 1.7, -1962], [790, 6, -1975], 50, 11, 'clear', 'winter', key='8-1', at=3082, stock='x34')),
    still('x-january-square', 'Railway Square, January', fly([-55, 1.7, -156], [-151, 34, -175], 60, 13, 'clear', 'winter', air=FROST), FOOT),
    moment('x-cab-night', 'Cab in night rain', RIDES['drive-rain-night'], 7),
]


def turned(scene, degrees, step=(0, 0), **more):
    """A fixed view, turned to the right by so many degrees, the eye moved by metres east and south."""
    (x, y, z), (u, h, w), a = scene['eye'], scene['aim'], radians(degrees)
    return {**scene, 'eye': [x+step[0], y, z+step[1]], 'aim': [x+step[0]+(u-x)*cos(a)-(w-z)*sin(a), h, z+step[1]+(u-x)*sin(a)+(w-z)*cos(a)], **more}


SEEN = {s['name']: s['view'] for s in FINDS if 'view' in s}
JANUARY = [(t, (x, z, y), (u, w, h), 50) for t in (0, 8) for (x, y, z), (u, h, w) in [(SEEN['x-january-rails']['eye'], SEEN['x-january-rails']['aim'])]]
FINDS += [
    still('x-wet-stop-2', 'The wet stop, without the shop', turned(SCENES['hero-still'], 10)),
    still('x-wet-stop-3', 'The wet stop', turned(SCENES['hero-still'], 20)),
    still('x-front-sea-2', 'A front over the sea, without the pole', turned(SEEN['x-front-sea'], 11), FOOT),
    still('x-sea-evening-2', 'Evening sky over the sea, without the pole', turned(SEEN['x-sea-evening'], 11), FOOT),
    still('x-january-square-2', 'Railway Square, January, a step aside', turned(SEEN['x-january-square'], 2, (0, 3)), FOOT),
    still('x-january-square-3', 'Railway Square, January, a step back to the other side', turned(SEEN['x-january-square'], 0, (0, -4)), FOOT),
    moment('x-january-tram', 'Helsinginkatu, January, the tram comes', glide('8-1', 3062, 9, 11, 'clear', 'winter', 8, JANUARY, stock='x34', world=True, air=FROST), 4),
    moment('x-january-tram-2', 'Helsinginkatu, January, the tram is close', glide('8-1', 3062, 9, 11, 'clear', 'winter', 8, JANUARY, stock='x34', world=True, air=FROST), 5.2),
    moment('x-cab-night-2', 'Cab in night rain, past the shops', RIDES['drive-rain-night'], 9.5),
    moment('x-cab-night-3', 'Cab in night rain, the next street', RIDES['drive-rain-night'], 34),
]
DAY += [
    moment('y-foot-sea', 'Own feet: along the sea, evening', towards(walk([445, 1728], [400, 1800], 21.3, 'clouds'), 11), 2.5, FOOT),
    moment('y-foot-sea-2', 'Own feet: over the bridge to the island', walk([437, 1741], [405, 1790], 21.3, 'clouds'), 3, FOOT),
]
K = lambda hour, side=-1: front('K-0', 11392, 30, hour, half=38, reach=14, off=4, side=side, air=ROWS)
DAY += [
    moment('y-tram-seat-2', 'Seat: the lime avenue, early morning', RIDES['row-cab'], 5.2, hour=6.7, air=ROWS),
    moment('y-rail-seat-2', 'Seat: line 15 in the wood, morning, no pole', drive('15-0', 6180, 7.4, speed=14, air=ROWS), 5.1, LIGHT),
    below('y-metro-seat-2', 'Seat: out of the tunnel into the morning', 'Sörnäinen', 0, 471, 'cab', 8.6),
    below('y-metro-seat-3', 'Seat: over the bridge in the morning', 'Kulosaari', 1, 967, 'cab', 8.6),
    # This train is longer than the green one, so its nose comes half a second earlier.
    moment('y-train-front-3', 'Outside: the K train, late afternoon', K(18), 2.75, TRAIN),
    moment('y-train-front-4', 'Outside: the K train, closer', K(18), 2.95, TRAIN),
    moment('y-train-front-5', 'Outside: the K train, sun behind it', K(18.8, 1), 2.85, TRAIN),
]
# A better picture for the people under the rockets: places that were strong by day, at midnight.
NEWYEAR = dict(weather='clear', season='winter', midnight=True)
FINDS += [
    still('m-senate', 'Midnight: Senate Square from the steps of the statue', fly([315, 1.65, 50], [345, 36, -56], 62, SOON(14), **NEWYEAR), FOOT),
    still('m-square', 'Midnight: Railway Square', turned(SEEN['x-january-square'], 0, (0, -4), **dict(NEWYEAR, hour=SOON(14))), FOOT),
    still('m-kallio', 'Midnight: a tram at Kallio', fly([448, 1.7, -1908], [395, 20, -1962], 66, SOON(14), 'clear', 'winter', **{**STOP, 'midnight': True})),
    moment('m-shore', 'Midnight: people at the sea', walk([445, 1728], [400, 1800], SOON(8), 'clear', 'winter', midnight=True, up=.1), 5, FOOT),
    moment('m-bridge-tram', 'Midnight: the tram on the bridge from the side', glide('12-1', 3330, 9, SOON(50), 'clear', 'winter', 16, [(t, (3400+9*t, 24, 2.4), (3372+9*t, 0, 5), 62) for t in (0, 16)], midnight=True), 9),
    moment('m-bridge-tram-2', 'Midnight: beside the tram on the bridge', glide('12-1', 3330, 9, SOON(50), 'clear', 'winter', 16, [(t, (3356+9*t, 20, 1.6), (3336+9*t, 0, 4.6), 60) for t in (0, 16)], midnight=True), 9),
    moment('m-bridge-tram-3', 'Midnight: the tram comes over the bridge', glide('12-1', 3330, 9, SOON(50), 'clear', 'winter', 16, [(t, (3446, 11, 1.2), (3424, 0, 5), 62) for t in (0, 16)], midnight=True), 9),
    moment('m-seat', 'Midnight: from a seat on the bridge', drive('12-1', 3380, SOON(44), 'clear', 'winter', 'saloon', seconds=16, speed=9, midnight=True), 14),
]
# Over the sound at Kulosaari, from higher up, because trees hid the train. The way is not known to the metre, so these look for the water.
OVER = [(f'm-metro-{past}', past) for past in (350, 550, 750, 900)]
DAY += [recorded(name, f'Outside: over the sound, {past} m', metro('p-'+name, 1, ('Kulosaari', past), [70, 34, 7], [14, 0, 1], 8.8), 1, METRO) for name, past in OVER]
SNOWY = dict(season='winter', weather='clear')
DAY += [
    recorded('m-metro-near', 'Outside: the bank at Kulosaari, nearer', metro('p-near', 1, ('Kulosaari', 350), [52, 15, 4.2], [22, 0, 1.2], 8.8), 1, METRO),
    # At 900 m the water begins to show ahead of the train.
    *[recorded(f'm-metro-{past}', f'Outside: over the sound, {past} m', metro(f'p-{past}', 1, ('Kulosaari', past), [66, 28, 4], [18, 0, 1], 8.8), 1, METRO) for past in (1180, 1300)],
    recorded('m-metro-ice', 'Outside: over the ice', metro('p-over-ice', 1, ('Kulosaari', 1240), [66, 28, 4], [18, 0, 1], 11.5, sky=SNOWY), 1, METRO),
]
DAY += [recorded('m-metro-station', 'Outside: the platform at Kalasatama, morning', kit.station('p-kala', 2, 'Kalasatama', [[0, 20, -4.6, 3.7], [2, 20, -4.6, 3.7]], [[0, -25, -3.6, 3], [2, -25, -3.6, 3]], 8.8), 1, METRO)]
PARTS += DAY+FINDS


# The gold from 56 s after midnight on, from three distances: which of them stays under the flash limit?
FILMS = [dict(name=name, label=label, mode='tram', film=True, take=0, ride=ride, hz=60 if name == 'gold-water' else 30) for name, label, ride in [
    ('gold-near', 'Cab, end of the bridge towards the town', drive('12-1', 4000, SOON(56), 'clear', 'winter', seconds=8, speed=9, midnight=True)),
    ('gold-middle', 'Cab, middle of the bridge', drive('12-1', 3380, SOON(56), 'clear', 'winter', seconds=8, speed=9, midnight=True)),
    ('gold-water', 'Under the bridge, the gold in the water', glide('12-1', 3440, 9, SOON(56), 'clear', 'winter', 8, [(t, (3420, 60, -12), (3600, 0, 24), 66) for t in (0, 8)], midnight=True)),
    ('gold-far', 'Cab, before the bridge', drive('12-1', 2900, SOON(56), 'clear', 'winter', seconds=8, speed=9, midnight=True)),
]]
# One way down through two stations: the second escalator goes on at the pace and the tilt of the first.
STEP = (5.4/14, -6.5/14, -11.2/14)
FILMS += [
    travel('glide-central', 'Central: through the arch, the great hall, down', 12, *through()[:2], 70, FOOT, key='12-0', s=245),
    # At that pace the window and the stairs count as 4.5 flashes a second. This one takes its time, goes over the heads and ends in front of them.
    travel('glide-hall', 'Central: through the arch into the great hall', 12, *hall(), 70, FOOT, key='12-0', s=245),
    # After the dark arch the exposure looks for its level for two seconds, so this one begins in the light.
    travel('glide-hall-2', 'Central: through the great hall', 12, *hall(way=15, first=-36.5), 70, FOOT, key='12-0', s=245, warm=4),
    # Three oom-pahs longer: the light settles and the nearest people leave the picture before the cut begins.
    travel('glide-hall-3', 'Central: through the great hall', 15, *hall(15, 16.5, first=-36.5), 70, FOOT, key='12-0', s=245, warm=4),
    # Longer again: until 2.3 s a child on the right wears the colours of the floor and looks see-through in a small picture.
    travel('glide-hall-4', 'Central: through the great hall', 18, *hall(18, 17.5, first=-35.5), 70, FOOT, key='12-0', s=245, warm=4),
    travel('glide-deep', 'Helsingin yliopisto, further down', 4, *[[[b, *(o+d*way for o, d in zip(at, STEP))] for b, way in ((0, 0), (4, 7.5))] for at in ((92.4, -1, -210.3), (103.7, -17.5, -233.6))], 70, METRO, hide=['water']),
    # At four metres a second the steps and the posts of the glass count as 7.5 flashes a second. This eye stands on a step and goes down with it,
    # .65 m a second along the slope, where the lights are in view. The second one looks over the steps.
    *[travel(name, 'Helsingin yliopisto, on the long escalator', 4, *[[[b, *(o+d*way for o, d in zip(at, STEP))] for b, way in ((0, 4.6), (4, 4.6+.65*4*28/60))]
             for at in ((92.4, -1, -210.3), (103.7, aim, -233.6))], 70, METRO, hide=['water'], warm=4) for name, aim in (('glide-rider', -17.5), ('glide-rider-2', -12))],
]


def calls(name, station, eyes, look, fov=66, doors=1, **more):
    """A Metro train stands with open doors on beat `doors`. The eye goes from the first to the second place in four beats."""
    return dict(name=name, label=station, mode=METRO, film=True, hz=15, take=4, shot=kit.station(
        'p-'+name, 4, station, [[t, *eye] for t, eye in zip((0, 4), eyes)], [[0, *look], [4, *look]], fov=fov, meet=dict(direction=0, station=station, lead=doors*28/60), **more))


def comes(name, label, key, stop, eyes, look, beats=4, back=60, sky=kit.SUN, speed=14, **more):
    """A commuter train comes in while the eye moves. Places are metres from `stop`."""
    move = lambda places: [[t, p[0]+back, *p[1:]] for t, p in zip((0, beats), places)]
    return dict(name=name, label=label, mode=TRAIN, film=True, hz=15, take=beats, shot=kit.platform('p-'+name, beats, stop-back, speed, move(eyes), move((look, look)), line=key, sky=sky, **more))


FILMS += [
    calls('hall-yliopisto', 'Helsingin yliopisto', ((35, -6, 2.8), (33, -6, 2.8)), (-20, -4.4, 2.8), 45, 2, hide=['water']),
    calls('hit-rastila', 'Rastila', ((17, -4.6, 2.8), (10, -4.6, 2.8)), (-25, -3.4, 3)),
    calls('hit-soukka', 'Soukka', ((22, -8, 4.2), (14, -8, 4.2)), (-28, -6, 5.4), hide=['water']),
    # Over the heads, because people walk up to the camera.
    calls('hall-yliopisto-2', 'Helsingin yliopisto', ((35, -5.4, 3.75), (33, -5.4, 3.75)), (-20, -5, 2.9), 45, 2, hide=['water']),
    calls('hit-rastila-2', 'Rastila', ((17, -4.6, 3.7), (10, -4.6, 3.7)), (-25, -3.6, 3)),
    comes('hit-airport', 'Lentoasema', 'I-0', 24003, ((27, 5, 2.4), (23, 5, 2.4)), (-10, 1, 3.6)),
    comes('hit-airport-2', 'Lentoasema', 'I-0', 24003, ((27, 5, 2.4), (23, 5, 2.4)), (-10, 1, 3.6), 4, 38),
    # The music stands still from picture 42 to 98 of this shot. The cut holds one picture there, and the train goes on after it.
    comes('hit-puistola', 'Puistola, with the dead stop', 'I-0', 13673, ((38, 4.6, 2.2), (36, 4.6, 2.2)), (0, 0, 3), 6, 55, RAIN),
    # The nose is nine metres away when everything stands still, and afterwards the whole train goes past.
    comes('hit-puistola-2', 'Puistola, the train held before the eye', 'I-0', 13673, ((38, 4.4, 1.9), (37.4, 4.4, 1.9)), (8, .6, 2.3), 6, 19, RAIN, hour=18.2),
    comes('hit-puistola-3', 'Puistola, the same against a low sun', 'I-0', 13673, ((38, 4.4, 1.9), (37.4, 4.4, 1.9)), (8, .6, 2.3), 6, 19, dict(season='autumn', weather='clear'), hour=17.4),
    # The nose ends large at the airport, and it stands nearer in the dead stop.
    comes('hit-airport-3', 'Lentoasema', 'I-0', 24003, ((27, 5, 2.4), (23, 5, 2.4)), (-10, 1, 3.6), 4, 44),
    comes('hit-puistola-4', 'Puistola, the train held before the eye', 'I-0', 13673, ((38, 4.4, 1.9), (37.4, 4.4, 1.9)), (8, .6, 2.3), 6, 14, RAIN, hour=18.2),
    comes('hit-puistola-5', 'Puistola, the same in the last sun', 'I-0', 13673, ((38, 4.4, 1.9), (37.4, 4.4, 1.9)), (8, .6, 2.3), 6, 14, dict(season='autumn', weather='clear'), hour=18),
    # Nearer to the edge, so that the lettering on the side of the train is seen at a flat angle.
    comes('hit-puistola-6', 'Puistola, closer to the edge', 'I-0', 13673, ((38, 3.2, 1.9), (37.4, 3.2, 1.9)), (8, .2, 2.3), 6, 14, dict(season='autumn', weather='clear'), hour=18),
    # A slower train: it stands still half-way in, and the shot ends as the nose arrives, before anybody can read the lettering on its side.
    comes('hit-puistola-7', 'Puistola, until the nose arrives', 'I-0', 13673, ((38, 4.4, 1.9), (37.4, 4.4, 1.9)), (8, .6, 2.3), 6, 25, dict(season='autumn', weather='clear'), 6, hour=18),
    # Further along the platform, where the pram is behind the camera.
    calls('hall-yliopisto-3', 'Helsingin yliopisto', ((15, -5.4, 3.75), (13, -5.4, 3.75)), (-40, -5, 2.9), 45, 2, hide=['water']),
    calls('hall-yliopisto-4', 'Helsingin yliopisto', ((3, -5.4, 3.75), (1, -5.4, 3.75)), (-52, -5, 2.9), 45, 2, hide=['water']),
]


def reel(name, label, ride, start, beats, mode='tram', hz=60, **more):
    """A ride filmed from the second `start` on, for so many oom-pahs of the music, without its sound."""
    return dict(name=name, label=label, mode=mode, film=True, hz=hz, take=start, beats=beats, ride={**ride, **more})


def above(scene, hour, seconds=8, **more):
    """A fixed view of qa/immersion.py as a ride, so that it can be filmed: places are those of the city."""
    (x, y, z), (u, w, v), fov = scene['eye'], scene['aim'], scene['fov']
    path = [(t, (x, z, y), (u, v, w), fov) for t in (0, seconds)]
    return dict(glide(scene['key'], scene['at'], 0, hour, 'clear', 'winter', seconds, path, **more), world=True)


# Midnight on the version whose ice takes on the light of the rockets, each at its length in the film.
GOLD = next(f for f in FILMS if f['name'] == 'gold-water')['ride']
FILMS += [
    reel('film-9a', 'Bridge, the first wall', RIDES['midnight-bridge'], 12.5, 8),
    reel('film-9c', 'Two people from behind, the rockets over them', towards(RIDES['midnight-people'], -22), 3.5, 8, up=.17),
    reel('film-9d', 'Above the roofs', above(SCENES['roofs'], SOON(24), midnight=True), .4, 4),
    reel('film-9e', 'The gold in the water', GOLD, 4.2, 8),
    reel('film-9s', 'The Cathedral under the rockets', above(fly([315, 1.65, 50], [347, 38, -56], 54, 12), SOON(13), midnight=True), 0, 8, FOOT),
    # The ice of the square changes its colour in one picture, so there is less of it and more sky.
    reel('film-9s-2', 'The Cathedral under the rockets, less of the ice', above(fly([315, 1.65, 50], [347, 58, -56], 54, 12), SOON(13), midnight=True), 0, 8, FOOT),
    reel('film-9d-2', 'Above the roofs, two oom-pahs longer', above(SCENES['roofs'], SOON(24), midnight=True), .4, 6),
    # The ice turns from gold to blue in one picture at 2.8, 6.68 and 7.35 s of the ride. This one lies between the first two: clean from its picture 50 on.
    reel('film-9e-2', 'The gold in the water, before the ice changes', GOLD, 2.9, 8),
]

# In 6b a person crosses right before the other tram, which then rushes past as 4.5 flashes a second. Other minutes of the same storm, as drafts.
FILMS += [reel(f'6b-{n}', f'Blizzard from the cab, {n} min past two', RIDES['blizzard-cab-220'], 1.2, 14, hz=15, hour=14+n/60) for n in (4, 9, 16)]

# After the dawn at the stop another place, not the same people again: the whole walk along the avenue as a draft, to pick its best four oom-pahs.
FILMS += [reel('5a-long', 'The avenue in gold, the whole way', RIDES['row-october'], 2, 14, hz=15)]

# 6c from seven metres further on, past the road sign that shows it its grey back.
FILMS += [reel('6c-2', 'A tram through the storm, past the sign', glide('12-1', 1370, 10, 14, 'overcast', 'winter', 8, [(0, (1421, 8.4, 1.7), (1389, 0, 1.2), 46), (4.6, (1421, 8.4, 1.7), (1417, .8, 1.2), 56), (8, (1421, 8.4, 1.7), (1443, .5, 1.2), 56)], blizzard=340), .3, 7, hz=15)]
# The bank in front ends in a straight line over the wheels, so the eye goes up and looks over it.
FILMS += [reel('6c-3', 'A tram through the storm, over the edge of the bank', glide('12-1', 1370, 10, 14, 'overcast', 'winter', 8, [(0, (1421, 8.4, 2.6), (1389, 0, 1.2), 46), (4.6, (1421, 8.4, 2.6), (1417, .8, 1.2), 56), (8, (1421, 8.4, 2.6), (1443, .5, 1.2), 56)], blizzard=340), .3, 7, hz=15)]
# The same storm on deep snow, from two places where the round sign stands beside the tram.
FILMS += [reel(name, 'A tram through the storm, the sign aside', glide('12-1', 1370, 10, 14, 'overcast', 'winter', 8, [(0, (s, off, 2.2), (s-32, 0, 1.2), 46), (4.6, (s, off, 2.2), (s-4, .8, 1.2), 56), (8, (s, off, 2.2), (s+22, .5, 1.2), 56)], blizzard=340), .3, 7, hz=15)
          for name, s, off in (('6c-4', 1421, 6.2), ('6c-5', 1413, 8.4))]

# The two inspectors sweep right in front of the tram, so the eye is low behind the rings and the tram comes up to it. `rings` is where they lie, in metres of the line.
def sweeping(key, rings, hour):
    path = [(t, (rings+9, -2.6, 1.5), (rings-9, .2, 1.5), 46) for t in (0, 10)]
    return dict(glide(key, rings-62, 7, hour, 'clear', 'winter', 10, path, stock='x34'), word='curling')


FILMS += [
    reel('5h-sweep', 'The inspectors sweep, Kauppatori', sweeping('2-0', 796, 14), 1.5, 16, hz=15),
    reel('5i-sweep', 'The inspectors sweep, Korkeasaari', sweeping('12-0', 2921, 17.5), 1.5, 16, hz=15),
]

# The Metro over the sound, in summer and over the ice: the eye goes along with the train for four oom-pahs.
FILMS += [dict(name=name, label=label, mode=METRO, film=True, hz=15, take=4, shot=metro('p-'+name, 1, ('Kulosaari', past), [66, 28, 4], [18, 0, 1], hour, 4, **more)) for name, label, past, hour, more in (
    ('sea-metro', 'The Metro over the sound', 1285, 8.8, {}), ('ice-metro', 'The Metro over the ice', 1225, 11.5, dict(sky=SNOWY)))]


# The short cut: something happens in every shot, and by day the sun lies on the ground.
def placed(key, at, speed, hour, eye, aim, fov=58, seconds=14, **more):
    """A tram drives and the camera stands: eye and aim are x and z of the city, and metres up. An eye below two metres stands on the ground."""
    return dict(glide(key, at, speed, hour, more.pop('weather', 'clear'), more.pop('season', 'summer'), seconds, [(t, eye, aim, fov) for t in (0, seconds)], **more), world=True)


KAIVO = lambda s, off, aim: glide('9-0', 3560, 6, 21.2, 'rain', 'autumn', 10, [(t, (s, off, 1.6), (s-28, aim, 2.2), 50) for t in (0, 10)], stock='x34')
OCTOBER = lambda hour: dict(RIDES['row-october'], hour=hour)
SHORT = [
    # The Cathedral on the left and the tram on Aleksanterinkatu from the right, with the sun in the back.
    reel('square-1', 'Senate Square at one, the tram on the right', placed('4-0', 1425, 8, 13, (290, 84, 1.7), (336, 45, 16)), .5, 18, hz=15),
    reel('turn-7', 'Senate Square, the tram turns towards the eye', placed('7-1', 7385, 6, 13.5, (386, 77, 1.7), (412, 60, 8.2), 50), .5, 20, hz=15),
    reel('doors-dusk', 'The tram stops, the doors open, people get on', RIDES['stop-dusk'], 5, 21, hz=15),
    *[moment(f'kruunu-{h}', f'Kruununhaka at {h}', front('7-1', 7330, 8, h, side=-1, air=ROWS), 3.4) for h in (10, 12, 14, 16)],
    *[moment(f'gold-{h}', f'The avenue in gold at {h}', OCTOBER(h), 7) for h in (11, 13, 16)],
    moment('kaivo-left', 'Kaivokatu in the rain, from the other side', KAIVO(3612, -4.6, 0), 4.5),
    moment('kaivo-far', 'Kaivokatu in the rain, further on', KAIVO(3650, 4, 0), 7),
    # Turned a little to the tram, away from the fence.
    moment('kaivo-left-2', 'Kaivokatu in the rain, turned to the tram', KAIVO(3612, -4.6, 1.6), 4.5),
    # South of the square the arcades begin at z 97, so the eye stands at the kerb.
    reel('square-5', 'Senate Square, the tram comes round the corner', placed('7-1', 7395, 6, 14, (392, 95.5, 1.7), (399, 45, 15), 60), 1, 20, hz=15),
    reel('square-6', 'Senate Square, the tram goes by before the Cathedral', placed('7-1', 7465, 8, 14, (322, 96.6, 1.7), (345, 20, 20), 62), 1, 20, hz=15),
    reel('square-4', 'Senate Square, people on the setts', placed('4-0', 1425, 8, 14, (322, 78, 1.7), (343, -20, 26), 52), 1, 8, hz=15),
    # Between two limes, close to the rails: the tram comes and the leaves begin to fly. From 3.6 s of the ride on its windows pass as 11 flashes a second.
    reel('limes', 'The avenue in gold, the leaves fly after the tram', glide('4-1', 780, 8, 13, 'clear', 'autumn', 12, [(t, (829, 3, 1.5), (797, .8, 3.2), 52) for t in (0, 12)], wet=.3), 2, 12, hz=15),
    # The same while the eye walks along the kerb.
    reel('square-walk', 'Senate Square on foot, the tram comes round the corner', dict(placed('7-1', 7395, 6, 13.5, (392, 95.5, 1.7), (399, 45, 15), 58), path=[(t, (401-1.3*t, 95.5, 1.7), (408-1.3*t, 45, 15), 58) for t in (0, 14)]), 1, 20, hz=15),
    # The shade of the houses on the south side takes the lowest quarter of that picture. Once the eye looks higher, and once it walks in the sun.
    reel('square-walk-2', 'Senate Square on foot, looking higher', dict(placed('7-1', 7395, 6, 13.5, (392, 95.5, 1.7), (399, 45, 15), 58), path=[(t, (401-1.3*t, 95.5, 1.7), (408-1.3*t, 45, 19.5), 55) for t in (0, 14)]), 1, 20, hz=15),
    reel('square-sun', 'Senate Square on foot, in the sun', dict(placed('7-1', 7385, 6, 13.5, (392, 78, 1.7), (399, 45, 15), 58), path=[(t, (400-1.3*t, 78, 1.7), (409-1.3*t, 32, 13), 58) for t in (0, 14)]), 1, 20, hz=15),
    # One picture of each storm from the cab, before the whole films are made.
    moment('3g-look', 'Rainbow from the bridge, the cloud', RIDES['storm-bow'], 6.4),
    moment('3b-look', 'The wall of rain from the cab, the cloud', RIDES['storm-wall'], 4),
    # Near the middle door, with the lane of the cars outside the picture.
    moment('doors-near', 'The doors open and people get off and on', dict(RIDES['stop-dusk'], path=[(t, (290.4, 4.2, 1.65), (280, .6, 1.6), 38) for t in (0, 27)]), 13.5),
    *[cycled(f'bike-{h}', f'Handlebar: Kaivopuisto at {h}', [780, 2, 1682.6, 1.079], None, h) for h in (13, 15, 17)],
]


def final(name, start, beats, **more):
    """The film of a picked still at full size: from the second `start` of its ride, for so many oom-pahs."""
    shot = next(s for s in COUNT+PARTS+FILMS+SHORT if s['name'] == name)
    return dict(shot, name='f-'+name, still=name, film=True, hz=60, wide=1920, take=start, beats=beats, **more)


FINAL = [
    dict(final('1a', 1.2, 6), wide=2912), final('1d', 5.7, 6), final('1c', 0, 4),
    final('2e-tram', 4.1, 4), final('2f-tram', 2.9, 4), final('2a-rail', 3.2, 4), final('2c-rail', 1.5, 4), final('2b-metro', 0, 4), final('2b-train', 2.1, 4),
    dict(final('7m-hush', 1, 6), wide=3200), final('7c-hush', 0, 6),
    *[final(n, 0, 2) for n in ('n10a', 'n9a', 'n8b', 'n7b', 'n6a')], *[final(n, 0, 1) for n in ('n5b', 'n4a', 'n3b', 'n2a')],
    final('x-kallio-dawn', 0, 4), final('x-october-low', 0, 4), final('5g-train', 0, 4), final('5a', 4.9, 4),
    final('glide-central', 0, 12), final('glide-hall', 0, 12), final('glide-hall-2', 0, 12), final('glide-hall-3', 0, 15), final('glide-hall-4', 0, 18), final('sea-metro', 0, 4), final('ice-metro', 0, 4), final('glide-deep', 0, 4), final('glide-rider', 0, 4), final('glide-rider-2', 0, 4), final('y-tram-front', 2.2, 4), final('y-rail-front', 1.3, 4), final('y-foot-out-2', 0, 4),
    final('6b-16', 2.8, 4), final('6c', 1.5, 4), final('6c-2', .5, 4), dict(final('6c-3', .5, 4), wide=2912), final('3k', 3.1, 4), final('5b', 5.1, 4), dict(final('5b-2', 5.1, 4), wide=2560), final('6f', 3.2, 4), final('6f-2', 1.5, 6), final('3n', 12.7, 4), dict(final('3a', 4.1, 4), wide=2592), final('3f', 5.8, 4), final('3r', 5.6, 4), final('3o', 5.6, 4), final('3b', 3.1, 4), final('3d', 2.45, 4), final('3h', 4, 4),
    # At 15.27 s of this ride the snow on the bridge gets brighter in one picture, so the film ends before it.
    final('film-9a', 11.45, 8), final('film-9d-2', .4, 6), final('film-9e-2', 2.3, 12), final('5h-sweep', 5.75, 4), final('2b-bike', 1, 4, air=ROWS), final('2b-bike-2', 1, 4, air=ROWS), final('2c-bike', 1, 4, air=ROWS), final('y-metro-seat-2', 0, 4), final('y-train-front-4', 1.15, 4), final('y-tram-seat-2', 4.2, 4), final('y-rail-seat-2', 4, 4), final('film-9s-2', 0, 8), final('y-foot-sea', 1.4, 4), final('x-wet-stop-3', 0, 4), final('x-front-sea-2', 0, 4), final('x-cab-night-2', 8.3, 4), final('x-january-square-2', 0, 4), final('x-january-tram-2', 3.45, 4),
    *[final(n, 0, 4) for n in ('hall-yliopisto-2', 'hit-rastila-2', 'hit-soukka', 'hit-airport-3')], dict(final('hit-puistola-5', 0, 6), wide=2560), final('hit-puistola-6', 0, 6), final('hit-puistola-7', 0, 6), final('hall-yliopisto-3', 0, 4), final('hall-yliopisto-4', 0, 4),
    *[dict(final(n, .5, 4), wide=2560) for n in ('6c-4', '6c-5')],
    # The last number is held through the silent beat.
    final('n1a', 0, 2),
    # The short cut.
    final('2d-bike', 1, 4, air=ROWS), final('bike-15', 1, 4), final('3g', 5.5, 6), final('limes', 1.5, 4), final('square-walk', 5.9, 6), final('square-walk-2', 5.9, 6), final('kruunu-14', 2.05, 4), final('kaivo-left-2', 2.7, 4), final('7a-hush', 8.5, 4), final('doors-near', 12, 9),
]
SHOTS = COUNT+PARTS+FILMS+SHORT+FINAL
CITY = None


def finale(stage):
    """The last flight of the live trailer at midnight: in the rockets, and in the gold at their end. It needs the lines of the map."""
    import interval
    interval.CITY = Path(stage)
    return [dict(name=f'f-bridge-{name}', label=f'The bridge from the air, {name}', mode='tram', film=True, hz=30, wide=1920, take=5, beats=16, ride=interval.midnight(after)) for name, after in (('rockets', 29), ('gold', 57))]


def pick(names):
    """Shots by name, or by the number of their part with a dot, such as `3.`."""
    return [s for s in SHOTS if not names or s['name'] in names or s in PARTS and s['name'][0]+'.' in names]


def view(city, shot):
    """What fly() or ride() in qa/immersion.py would give."""
    if 'match' not in shot:
        return shot.get('view', {})
    line, kind = shot['key'].split('-')[0], shot['kind']
    kind = kind or ('x54' if line in match_cut.LONG else 'x34')
    seen = match_cut.camera(city, shot['key'], shot['at'], kind, **shot['match'])
    return dict(seen, hour=shot['hour'], weather=shot['weather'], season=shot['season'], key=shot['key'], at=shot['at'], stock=kind, speed=0, **shot['more'])


def standing(city, shot):
    """A fixed view as a ride, for stills.py: the tram stands, and rain, snow and people move."""
    v = view(city, shot)
    (x, y, z), (u, h, w) = v['eye'], v['aim']
    path = [(t, (x, z, y), (u, w, h), v['fov']) for t in (0, 8)]
    return dict(v, mode='drive', view='exterior', seconds=8, path=path, world=True, stays=True)


def beside(city, key, s, right, up):
    """A place by its metres along a line, right of the track and above the rails."""
    a, b, p = city.rail(key, s-.5), city.rail(key, s+.5), city.rail(key, s)
    n = hypot(b[0]-a[0], b[2]-a[2])
    return p[0]-(b[2]-a[2])/n*right, p[1]+up, p[2]+(b[0]-a[0])/n*right


def around(city, x, z):
    """Trees and street furniture of the tile of a place and its neighbours."""
    for i in range(int((x-20)//192), int((x+20)//192)+1):
        for k in range(int((z-20)//192), int((z+20)//192)+1):
            yield from things(city, i, k)


def things(city, i, k, known={}):
    if (i, k) not in known:
        import gzip
        tile = city.folder/f'tiles/{i}_{k}.rc'
        data = json.loads(gzip.open(tile).read()) if tile.exists() else {}
        known[i, k] = [('tree', p[0], p[2]) for p in data.get('plants', [])]+[(p[0], p[1], p[3]) for p in data.get('props', [])]
    return known[i, k]


def in_the_way(city, shot):
    """Walls around the eye, and what stands between it and the number."""
    v, out = view(city, shot), []
    for _, (along, right, up), *_ in shot.get('ride', {}).get('path') or ():
        x, y, z = beside(city, shot['ride']['key'], along, right, up)
        if city.inside(x, z, y):
            out.append(f'inside a house at {along} m')
        out += [f'{kind} {hypot(a-x, b-z):.1f} m from the eye' for kind, a, b in around(city, x, z) if hypot(a-x, b-z) < (2.5 if kind == 'tree' else .7)]
    if not v.get('eye'):
        return out
    x, y, z = v['eye']
    if y > 2 and city.inside(x, z, y) or y < 2 and city.inside(x, z, 12):
        out.append('inside a house')
    if 'match' not in shot:
        return out
    to = city.number(shot['key'], shot['at'], v['stock'])[0]
    dx, dz = to[0]-x, to[2]-z
    n = hypot(dx, dz)
    for kind, a, b in around(city, x, z):
        along, off = ((a-x)*dx+(b-z)*dz)/n, abs((a-x)*dz-(b-z)*dx)/n
        if -.5 < along < n and off < (2.2 if kind == 'tree' else .9):
            out.append(f'{kind} {along:.1f} m ahead, {off:.1f} m aside')
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city')
    parser.add_argument('what', choices=['check', 'hand', 'sheet'])
    parser.add_argument('words', nargs='*')
    args = parser.parse_args()
    city, words = match_cut.City(args.city), args.words
    SHOTS.extend(finale(args.city))
    skip = dict(check=0, hand=3, sheet=2)[args.what]
    own, names = words[:skip], words[skip:]
    shots = pick(names)
    if args.what == 'check':
        for shot in shots:
            print(shot['name'], '; '.join(in_the_way(city, shot)) or 'free')
    elif args.what == 'hand':
        topic, commit, thread = own
        home = Path(subprocess.check_output(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], text=True).strip()).parent
        data = dict(topic=topic, commit=commit, thread=thread, by='00:00', compare=False, look='Stills of the storyboard. Ultra.',
                    films=[dict(name=topic, script=str(HERE/'stills.py'), args=' '.join(['STAGE OUT WEB', *(s['name'] for s in shots if s.get('film') or 'match' not in s)]), seconds=0)] if any(s.get('film') or 'match' not in s for s in shots) else [],
                    views=[dict(name=s['name'], levels=[5], width=WIDTH, height=HEIGHT, view=view(city, s)) for s in shots if 'match' in s and not s.get('film')])
        (home/f'.local/studio/in/{topic}.json').write_text(json.dumps(data, indent=1), encoding='utf8')
        print(len(shots), 'views')
    else:
        sheet(Path(own[0]), Path(own[1]), shots)


def sheet(folder, to, shots, columns=3, wide=640):
    from PIL import Image, ImageDraw, ImageFont
    found = [(s, folder/f"{s['name']}.jpg") for s in shots if (folder/f"{s['name']}.jpg").exists()]
    high = wide*HEIGHT//WIDTH
    page = Image.new('RGB', (columns*(wide+4)-4, -(-len(found)//columns)*(high+22)), 'white')
    draw, font = ImageDraw.Draw(page), ImageFont.truetype('arial.ttf' if sys.platform == 'win32' else 'DejaVuSans.ttf', 14)
    for i, (shot, file) in enumerate(found):
        x, y = i % columns*(wide+4), i//columns*(high+22)
        page.paste(Image.open(file).convert('RGB').resize((wide, high)), (x, y+20))
        draw.text((x+4, y+2), f"{shot['name']}  [{shot['mode']}]  {shot['label']}", fill='black', font=font)
    page.save(to, quality=88)


if __name__ == '__main__':
    main()
