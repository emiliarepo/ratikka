"""Find new spikes on the low side of retaining walls. Run python -m qa.wall_feet NEW/city OLD/city."""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy.ndimage import maximum_filter

from scripts.retaining_walls import T, face_heights, layers, read

# Start just outside the 30 cm face. A quarter metre catches a single torn paving triangle.
OFFSETS = np.array([.36, .5, .75, 1, 1.25, 1.5, 1.75, 2])


def sections(row):
    """Sample each section once along its length, even when several points rise across it."""
    wall = np.reshape(row[1], (-1, 4))[:, :2]
    for start, delta in zip(wall, np.diff(wall, axis=0)):
        length = np.linalg.norm(delta)
        if length < .01:
            continue
        count = int(np.ceil(length/.25))
        along = start + (np.arange(count)[:, None]+.5)/count*delta
        normal = np.array([-delta[1], delta[0]])/length
        yield along[:, None, :] + OFFSETS[:, None]*normal, np.full(count, length/count)


def spikes(before, after):
    """Compare the same world positions on both walking meshes, including sideways shifts and cuts."""
    origin = np.array([after['i'], after['k']])*T
    changed = np.any(layers(before) != layers(after), axis=2)
    if before.get('splitGround') != after.get('splitGround'):
        changed[:] = True
    if not changed.any():
        return
    # A vertex can move a metre into the next cell.
    near = maximum_filter(changed, 5)
    for index, row in enumerate(after.get('retaining', ())):
        parts = list(sections(row))
        if not parts:
            continue
        points, metres = map(np.concatenate, zip(*parts))
        local = points-origin
        inside = ((local >= 0) & (local <= T)).all(axis=(1, 2))
        x, z = np.floor(local).astype(int).clip(0, T).transpose(2, 0, 1)
        use = inside & near[z, x].any(axis=1)
        if not use.any():
            continue
        points = points[use]
        old, new = (face_heights(tile, points.reshape(-1, 2)).reshape(points.shape[:2]) for tile in (before, after))
        rise = new-new.min(axis=1, keepdims=True)
        # Exclude an existing bank and half a centimetre of packing noise.
        bad = (rise > .4) & (old-old.min(axis=1, keepdims=True) <= .4) & (new > old+.005)
        if bad.any():
            peak = np.unravel_index(np.where(bad, rise, 0).argmax(), rise.shape)
            yield rise[peak], index, bad.sum(), metres[use][bad.any(axis=1)].sum(), *points[peak]


def main(new, old):
    def files(city):
        return json.loads((city.parent/'release.json').read_bytes())['files']

    previous = files(old)
    found = []
    for name, digest in files(new).items():
        if not name.startswith('tiles/') or name not in previous or previous[name] == digest:
            continue
        tile = read(new/name)
        if tile.get('retaining'):
            for rise, index, count, metres, x, z in spikes(read(old/name), tile):
                found.append((rise, Path(name).stem, index, count, metres, x, z))
    print(f'{sum(r[3] for r in found)} new raised samples on {sum(r[4] for r in found):.2f} m of wall')
    for rise, tag, index, count, metres, x, z in sorted(found, reverse=True)[:10]:
        print(f'{tag} wall {index} at {x:.2f}, {z:.2f}: {rise:.3f} m rise, {count} points along {metres:.2f} m')
    return int(bool(found))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('new', type=Path)
    parser.add_argument('old', type=Path)
    args = parser.parse_args()
    raise SystemExit(main(args.new, args.old))
