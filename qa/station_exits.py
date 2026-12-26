"""Can everybody who gets off a commuter train reach the street, and the next train again?

A walker looks for every way out of the station with the steps of the game, never onto the
rails. Then it boards the next train and rides the lifts.
Benches and posts may move: only a station with no way past them fails.
A second walker goes straight along the platform. It fails if something stops it that is not drawn.
"""
from argparse import ArgumentParser
from math import sin, sqrt
from pathlib import Path

from qa.browser import ROOT, chromium
from qa.regional_selector import pinned_city

# Metres across and along the tracks, then the height. An exit can belong to one line only,
# or 'lift' if only a lift goes there.
# Lifts: across, along, the side of the upper door, top, bottom, and a middle floor.
STATIONS = {
    # The timetable chooses the departure track within each bank.
    'Helsinki': [
        ((-200, -100, -sin(.052)),
         [(23, 237, 2.95), (-115, 190, 4.05), (-18, 61, 4.1), (-78, 61, 4.1)],
         [])],
    'Ilmala': [
        ((-1383.35, -4221.3, -0.695),
         [(32.14, -153.73, 30.71), (-9.77, -155.5, 31.07), (3, 5.7, 35.05), (0, 12.6, 19.96)],
         [(0, 0, 1, 35.05, 19.96, 25.53)])],
    'Puistola': [
        ((5063.823, -11963.769, 0.224),
         [(21, -3.2, 13.6)],
         []),
        ((5005, -11695.6, 0.215),
         [(-27, 10.6, 17.78), (12, -14.8, 13.45)],
         [(-1.17, 0, 1, 18.98, 13.65), (1.17, 0, 1, 18.98, 13.65)])],
    'Tikkurila': [
        ((5485.475, -13714.488, 0.2240284),
         [(-36.5, 35, 20.22), (-47, 35, 19.84), (-59.7, -36, 19.6), (63, -5.84, 19.55), (32.6, 38, 19.7),
          (30, -15.9, 19.7), (-46.2, 8.54, 31.02), (20, -130.8, 15.15), (-36.4, -118.1, 19.89), (-36.3, -145, 18.95),
          (19, -114.8, 19.42), (20, 191.68, 14.95), (-46.26, 168.42, 19.75)],
         [(-19.93, -133.65, -1, 19.84, 15.15), (-2.61, -133.65, -1, 19.84, 15.15),
          (-20.7, 0, 1, 31.02, 20.19, None, True), (-4.7, 0.2, 1, 31.02, 20.19, None, True),
          (-41.3, 17.5, -1, 31.02, 20.22)]),
        # The doors of these lifts look across the platforms.
        ((5500.573, -13711.428, -0.9745826),
         [],
         [(0, 0, 1, 31.02, 20.19, None, True), (-3.5, 0, 1, 31.02, 20.19, None, True)])],
    'Hiekkaharju': [
        ((5742, -14905, 0.224),
         [(-23.21, -143.06, 24.94), (-39.73, 132.26, 21.32), (20, -125, 20.3)],
         [(-1.3, -136, -1, 25.73, 19.74), (1.75, 138, 1, 26.6, 20.61)])],
    'Tapanila': [
        ((4593, -10337, 0.51),
         [(-41.37, -94.61, 27.45), (22.03, 128.31, 17.5)],
         [(1.25, -82.2, -1, 27.41, 21.73)])],
    'Käpylä': [
        ((35.87, -5597.59, 0.77657024),
         [(14, 120, 34.2), (20, -147.7, 31.55)],
         [(-5.4, 142.2, 1, 34.2, 27.26), (14, 140.4, 1, 34.2, 27.26)])],
    'Oulunkylä': [
        ((1092.58, -6436.15, 0.69930172),
         [(22, -115, 18.2)],
         [(2.3, 137.8, -1, 22.108, 17.1)])],
    'Pukinmäki': [
        ((2650.51, -8054.95, 0.68837551),
         [(-27, -94, 8.35), (23, 1.5, 7.6), (22, 107, 10.15)],
         [(-1, 100.9, -1, 16.4, 10.15)])],
    'Malmi': [
        ((3585.39, -9021.2, 0.67504241),
         [(2.05, -81, 23.66), (-32.6, 72, 17.4), (11.3, 96, 17.15)],
         [(-3.9, -73.5, -1, 23.66, 18.46), (-2.3, 101.5, -1, 26, 18.25), (2.3, 101.5, -1, 26, 18.25),
          (-48, 86, -1, 26, 17.65), (46, 86, -1, 26, 16.55), (-3.7, -124.2, 1, 23.9, 17.7)])],
    'Pohjois-Haaga': [
        ((-3453.93, -6747.62, 0.393),
         [(21, 0, 22.94), (-18, 0, 22.94)],
         [(10.6, -7, 1, 28.81, 22.94), (-10.6, -7, 1, 28.81, 22.94)])],
    'Kannelmäki': [
        ((-3800.71, -7764.3, -0.841),
         [(20.7, 4.4, 25.12, 'I'), (-15.5, -20, 24.76, 'P'), (11.3, 133, 19), (17, 193.4, None)],
         [])],
    'Malminkartano': [
        ((-4689.79, -8878.56, -0.432),
         [(7.3, -168, 23.31, 'I'), (15.1, 251, 22.85, 'I'), (-8.6, -168, 23.31, 'P'),
          (-12.2, 251, 22.85, 'P')],
         [])],
    'Huopalahti': [
        ((-2965.52, -5436.17, -0.812),
         [(-11.7, -12, 16.96), (-11.7, -1.8, 17.23, 'lift'), (-11.1, -149, 17.5), (38, -164, 18.92),
          (41, 134.7, 19.04), (-10.3, 150.5, 22.1)],
         [(1.6, 0, 1, 22.71, 17.27), (0.2, -135.5, 1, 22.71, 17.4, None, True),
          (16.1, -135.5, 1, 22.69, 17.4, None, True)]),
        # The doors of this lift look across the platform.
        ((-2957.967, -5454.387, 0.5837),
         [],
         [(0, 0, 1, 22.64, 17.27, None, True)])],
    'Louhela': [
        ((-5097.1054, -11196.415, -0.244),
         [(22, -16, 31.17), (-22, -16, 32.3)],
         [(1.48, -2.1, 1, 38.26, 32.3)]),
        ((-5144.056, -11372.226, -0.245),
         [(0, 74, 31.4)],
         [])],
    'Martinlaakso': [
        ((-5163.4, -11942, 0.121),
         [(22, -16, 32), (-22, -16, 33.44)],
         [(1.48, -2.1, 1, 39.46, 32.84)]),
        ((-5139.441, -12176.46, 0.062),
         [(0, 40, 34.9)],
         [])],
    'Myyrmäki': [
        ((-5040.6935, -10213.5925, 0.03426, True),
         [(0, 32, 29.1)],
         []),
        ((-5034.5, -10338, 0),
         [(0, 0, 31.19, 'I'), (-19, 0, 31.45, 'P')],
         []),
        ((-5028.63, -10214.006, -0.0418),
         [],
         [(0, -2.61, 1, 34.86, 29.1, None, True)]),
        ((-5052.757, -10213.179, 0.02831, True),
         [],
         [(0, -2.61, 1, 34.8, 29.1, None, True)])],
}


def frame(x, z, tx, south=False):
    """Positive distances run north, or south if the station is drawn that way round."""
    return dict(x=x, z=z, tx=tx, tz=sqrt(1-tx*tx) * (1 if south else -1))


def place(pose, r, s):
    return pose['x']-r*pose['tz']+s*pose['tx'], pose['z']+r*pose['tx']+s*pose['tz']


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('names', nargs='*', help='Stations, all without one')
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--time', type=int, default=28800, help='Seconds after midnight')
    args = parser.parse_args()
    assert set(args.names) <= set(STATIONS), list(STATIONS)
    # `npm run build` makes these files.
    look, stroll = (Path(__file__).with_name(name).read_text() for name in ('exits.mjs', 'platforms.mjs'))
    faults = []
    with pinned_city(args.stage, args.web) as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 800, 'height': 450})
        page.goto(url + '/?qa', wait_until='commit')
        page.wait_for_function('window.__ratikkaSmoke', timeout=120000)
        for name in args.names or STATIONS:
            for line in 'IP':
                exits, lifts = [], []
                for pose, ways, cars in STATIONS[name]:
                    pose = frame(*pose)
                    for r, s, y, *only in ways:
                        lift = 'lift' in only
                        if not only or lift or line in only:
                            x, z = place(pose, r, s)
                            exits.append(dict(name=f'{r}, {s}', x=x, z=z, y=y, lift=lift))
                    for r, s, side, top, bottom, *rest in cars:
                        middle, same = (*rest, None, None)[:2]
                        lifts.append(dict(pose=pose, r=r, s=s, side=side, top=top, bottom=bottom, middle=middle, same=bool(same)))
                # The lifts are the same from either train.
                result = page.evaluate(look, dict(key=f'{line}-0', name=name, time=args.time, exits=exits,
                                                  lifts=lifts, ride=line == 'I'))
                walk = page.evaluate(stroll, dict(key=result['arrival'], name=name, **{'from': result['from']}))
                found = result.pop('faults') + walk.pop('faults')
                print(line, name, f'{len(exits)} exits', found or 'passed', result, walk, flush=True)
                faults += [f'{line} {name}: {fault}' for fault in found]
    assert not faults, faults


if __name__ == '__main__':
    main()
