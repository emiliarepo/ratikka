"""Seat ground-only RC instances on the same triangles used for walking."""
import numpy as np

from .geo import T
from .perustus import triangle_height


FURNITURE = {'light', 'signal', 'seat', 'rack', 'bin'}
WALL = 1.5  # metres a cell of one metre climbs


def source_matches(terrain, x, z, old):
    """Bound the original bilinear sample before x, y and z were rounded to cm."""
    def sample(xs, zs):
        x0, z0 = np.clip([xs, zs], 0, T)
        i, k = np.minimum([x0, z0], T-1).astype(int)
        s, t = x0-i, z0-k
        return ((1-t)*((1-s)*terrain[k,i]+s*terrain[k,i+1])+
                t*((1-s)*terrain[k+1,i]+s*terrain[k+1,i+1]))

    at = sample(x, z)
    # One half centimetre each for the stored anchor and packed height field.
    ok = np.abs(at-old) <= .010001
    missed = ~ok
    if not missed.any():
        return ok
    # At whole metres the rounding interval straddles a cell boundary.
    # Include the seam itself as well as both ends of each interval.
    x, z = x[missed], z[missed]
    samples = [sample(x+u, z+v) for u in (-.005, 0, .005) for v in (-.005, 0, .005)]
    ok[missed] = ((old[missed] >= np.minimum.reduce(samples)-.010001) &
                  (old[missed] <= np.maximum.reduce(samples)+.010001))
    return ok


def clear_walls(i, k, terrain, plants):
    """Drop the plants whose ground cell is the face of a wall, where they would hang in the air."""
    if not plants:
        return
    x, z = (np.array([(p[0], p[2]) for p in plants]) - np.array([i, k])*T).T
    inside = (x >= 0) & (x <= T) & (z >= 0) & (z <= T)
    u, v = np.clip([x, z], 0, T-1).astype(int)
    climb = np.ptp([terrain[v,u], terrain[v,u+1], terrain[v+1,u], terrain[v+1,u+1]], axis=0)
    plants[:] = [p for p, bare in zip(plants, inside & (climb > WALL)) if not bare]


def seat_anchors(i, k, terrain, plants, props):
    """Use final horizontal positions. Preserve independent elevated placements."""
    furniture = [p for p in props if p[0] in FURNITURE]
    points = [(p[0], p[2]) for p in plants] + [(p[1], p[3]) for p in furniture]
    if not points:
        return
    x, z = (np.asarray(points) - np.array([i, k])*T).T
    inside = (x >= 0) & (x <= T) & (z >= 0) & (z <= T)
    u, v = np.clip([x, z], 0, T-1).astype(int)
    a, b, c, d = np.rint(np.array([terrain[v,u], terrain[v,u+1],
                                  terrain[v+1,u], terrain[v+1,u+1]])*100)
    old = np.array([p[1] for p in plants] + [p[2] for p in furniture])
    ground = inside & source_matches(terrain, x, z, old)
    cm = triangle_height(a, b, c, d, x-u, z-v)
    for n in np.flatnonzero(ground):
        y = round(float(cm[n]))/100
        if n < len(plants):
            plants[n][1] = y
        else:
            furniture[n-len(plants)][2] = y
