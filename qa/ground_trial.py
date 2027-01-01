"""Look for lost railway walls, spikes and closed ways on a trial before a regional bake.

    python -m qa.ground_trial TRIAL/city LIVE/city

Bake the listed tiles with their neighbours on top of a complete city. Use --cells for another area.
"""
import argparse
import sys
from pathlib import Path

from qa.bridge_room import tight
from qa.street_scan.__main__ import OSM, lines, look
from qa.street_scan.compare import blocked, listed, rails
from qa.wall_feet import spikes
from qa.walls_beside_tracks import gone, read, tracks, walls
from qa.world.ways import T, load

# Railway cutting, wall below a bridge, Pasila bank, Ilmala steps, eastern bridge,
# Telakanpuistikko and Eevanmäki footways, and an ordinary street in the centre.
CELLS = ('-7_-21', '-6_-21', '-3_-19', '-8_-22', '19_-35', '-4_5', '-6_-19', '0_4')


def neighbours(cells):
    return {(i+a, k+b) for i, k in cells for a in (-1, 0, 1) for b in (-1, 0, 1)}


def wall_changes(old, new, cells):
    """Only score old walls inside the trial. A replacement can be across a tile edge."""
    def paths(city, keys):
        return [city/'tiles'/f'{i}_{k}.rc' for i, k in sorted(keys)]

    before, after = paths(old, cells), paths(new, cells)
    nearby = paths(new, neighbours(cells))
    length, lost = gone([w for tile in walls(before) for w in tile],
                        [w for tile in walls(p for p in nearby if p.exists()) for w in tile], tracks(old))
    print(f'{length:.0f} m of railway walls checked')
    for metres, line in lost:
        at = line.interpolate(.5, normalized=True)
        yield f'{metres} m of railway wall missing at {at.x:.1f}, {at.y:.1f}'
    for a, b in zip(before, after):
        for rise, index, _, metres, x, z in spikes(read(a), read(b)):
            if rise > 1:
                yield f'{b.stem} wall {index} at {x:.1f}, {z:.1f} has a new {rise:.2f} m spike along {metres:.1f} m'


def steps(old, new, cells, source):
    """Use the street scan's own walk, with identical way samples on both sides."""
    ways = load(source)
    # Simplification only removes points. Skip distant ways before constructing their geometry.
    nearby = [w for w in ways if any((x//T, z//T) in cells for x, z in zip(w[-1][::2], w[-1][1::2]))]
    walks = lines(nearby, cells)
    if not walks:
        raise ValueError('No mapped ways in the selected tiles. Check --map and --cells.')
    kinds = {w[0]: w[1] for w in nearby}
    shared = dict(ways=[w[0] for w in walks], kinds=[kinds[w[0]] for w in walks], **rails(old))
    cities = []
    for city in (old, new):
        _, cost, places = look(city.resolve(), dict(ways=walks, step=10, stepsOnly=True), None, ())
        if cost['broken'] or cost['missing'] or not len(places):
            raise ValueError(f'Incomplete street scan of {city}: {cost}')
        print(f'{city}: {len(places)} places')
        cities.append(dict(shared, places=places))
    return blocked(cities)[0]


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('trial', type=Path)
    parser.add_argument('live', type=Path)
    parser.add_argument('--cells', nargs='+', default=CELLS)
    parser.add_argument('--map', type=Path, default=OSM)
    # A tile such as -7_-21 starts with a minus sign but is not an option.
    args = parser.parse_args([' '+a if a.startswith('-') and a[1:2].isdigit() else a for a in sys.argv[1:]])
    cells = {tuple(map(int, key.split('_'))) for key in args.cells}
    faults = list(wall_changes(args.live, args.trial, cells))
    clearance = tight(read(args.trial/'paths.rc'), read(args.live/'paths.rc'), cells)
    for name, (room, before, x, z) in clearance.items():
        faults.append(f'{name} leaves {room:.2f} m over the track at {x:.0f}, {z:.0f}, previously {before:.2f} m')
    for fault in faults:
        print(fault, flush=True)
    shut = steps(args.live, args.trial, cells, args.map)
    print(f'{len(shut)} newly blocked ways')
    if shut:
        print(listed(shut))
    if faults or shut:
        raise SystemExit('Inspect these places in the client and correct the trial before baking the region.')


if __name__ == '__main__':
    main()
