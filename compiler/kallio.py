"""Trim the interpolated church hill inside the granite retaining walls only."""
import numpy as np


def lower_slopes(x, z, h):
    """The surface h with lower slopes. x,z are its grid coordinates in local metres, h is in N2000."""
    h = h.copy()
    dx, dz = x - 190.36, z + 1581.05
    c, s = np.cos(.054), np.sin(.054)
    u, v = c*dx-s*dz, s*dx+c*dz
    radius = np.hypot(u, v)
    # The DEM blends across each vertical face. Start the transition under the
    # stone to leave an interpolation margin for both triangles of each metre.
    def lower(mask, distance, level):
        weight = np.clip(1.7 + distance, 0., 1.)
        h[mask] -= (np.maximum(h-level, 0)*weight)[mask]

    lower((v > -2) & (v < 12) & (u > -24.9) & (u < 28.7),
          np.minimum(v-1.6, radius-9.9), 26.9-.025*u)
    lower((u > 25) & (u < 30) & (v > -21) & (v < 2), u-28.3, 26.28)
    lower((u > 17) & (u < 29) & (v > -23) & (v < -16),
          np.minimum(u-20.4, -19-v), 26.67)
    # Preserve the uphill grade under the treads. Trim the adjacent turf.
    east = (u > 17) & (u < 25.45) & (v > -49) & (v < -18.9)
    base = 26.05 + np.clip((v+35)/15, 0., 1.)*.62
    ramp = 25.93 + np.clip((25.23-u)/6.82, 0., 1.)*4.18
    lower(east, np.minimum.reduce([u-20.4, v+49, -19-v]),
          np.where(abs(v+32.75) < 1.26, ramp, base))
    return h


def grade(land):
    from .geo import X0, Z0
    x, z = np.meshgrid(np.arange(160, 224), np.arange(-1637, -1563))
    area = np.s_[-1637-Z0:-1563-Z0, 160-X0:224-X0]
    land.put(area, lower_slopes(x, z, land.h[area]))


def clear_steps(plants):
    """Suppress only generated undergrowth in the footprint of the east flight."""
    def on_steps(row):
        if len(row) != 6 or row[4] not in ('bush', 'grass', 'flower'):
            return False
        dx, dz = row[0]-190.36, row[2]+1581.05
        u = .99854235*dx - .05397376*dz
        v = .05397376*dx + .99854235*dz
        return 17.9 < u < 26.4 and abs(v+32.75) < 2.15

    return [p for p in plants if not on_steps(p)]
