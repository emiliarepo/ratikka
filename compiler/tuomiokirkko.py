"""Trim the interpolated terrain that curls up the two Hallituskatu plinths."""
import numpy as np

from .geo import X0, Z0


def grade(land):
    # Same survey frame as src/town/landmarks/tuomiokirkko/ground.ts.
    x, z = np.meshgrid(np.arange(274, 419), np.arange(-14, 10))
    area = np.s_[-14-Z0:10-Z0, 274-X0:419-X0]
    h = land.h[area]
    c, s = np.cos(.054), np.sin(.054)
    u = (x-345.16)*c - (z+56.18)*s
    v = (x-345.16)*s + (z+56.18)*c
    # Fit the plinth fronts back into the existing Hallituskatu pavement.
    # The 1 m cells interpolate across the foundation from inside the building.
    # End the cut under the walls, clear of the main steps and the road.
    a = np.abs(u)
    west = u < 0
    edge = np.where(a >= 54.5, np.where(west, 53.38, 54.04),
                    np.where(west, 55., 55.68))
    target = np.where(west, 9.77 + .011*(a-54), 8.93 - .012*(a-54))
    mask = (a > 31.7) & (a < 66.1) & (v >= edge-1.22) & (v <= 60.35)
    target -= np.maximum(v - 56., 0.) * .043
    land.put(area, np.where(mask, np.minimum(h, target), h))
