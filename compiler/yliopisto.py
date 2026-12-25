"""Vuorikatu 12. Local +u east along the threshold, +v uphill to the south."""
import numpy as np

from .geo import X0, Z0


def axes(x, z):
    dx, dz = x - 87.16, z + 160.26
    return (dx - .05*dz)/1.0025, (dz + .05*dx)/1.0025


def grade(land):
    """Fit the single-valued DEM below the two flights and the recessed lobby."""
    x, z = np.meshgrid(np.arange(76, 105), np.arange(-180, -143))
    area = np.s_[-180-Z0:-143-Z0, 76-X0:105-X0]
    h = land.h[area]
    u, v = axes(x, z)
    clip = lambda a: np.clip(a, 0, 1)
    w = clip((u+10)/3)*clip((15-u)/3)*clip((v+20)/3)*clip((15-v)/4)
    # The diagonally narrowing plaza must feather out before the road or track.
    w *= clip((u+8.8+.65*np.minimum(v, 0))/2.5)
    ramp = clip((v-.35)/3.84) + clip((v-5.19)/3.84)
    target = 6.28 + 1.96*ramp
    # Leave room for terrain interpolation under the cheeks of both stairs.
    well = clip(4.05-abs(u))*clip((9.0-v)/2.0)
    target -= well*(target-6.28)
    land.put(area, h+(target-h)*w)
