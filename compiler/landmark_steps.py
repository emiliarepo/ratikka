"""Full stair footprints where the mapped walking line is narrower than the treads."""
import math

import shapely as sh
from shapely.affinity import rotate

from .geo import T


def flight(x, z, yaw, left, top, right, bottom):
    return rotate(sh.box(x+left, z+top, x+right, z+bottom), -yaw, origin=(x, z), use_radians=True)


# Survey frames of the east flight at Kallio and the cathedral steps facing Senate Square.
FLIGHTS = (flight(190.36, -1581.05, .054, 17.9, -34.9, 26.4, -30.6),
           flight(345.16, -56.18, .054, -29.2, 39.95, 29.2, 58.))
BY_TILE = {}
for steps in FLIGHTS:
    x0, z0, x1, z1 = steps.bounds
    for i in range(math.floor(x0/T), math.floor(x1/T)+1):
        for k in range(math.floor(z0/T), math.floor(z1/T)+1):
            BY_TILE.setdefault((i, k), []).append(steps)


def on_steps(plant, flights):
    """Only generated plants. Surveyed trees carry a seventh field with their source ID."""
    return len(plant) == 6 and any(sh.intersects_xy(f, plant[0], plant[2]) for f in flights)
