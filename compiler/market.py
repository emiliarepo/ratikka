"""Hakaniementori. Close the construction pit under the restored hall."""
import numpy as np
from .geo import X0, Z0


def restore(land):
    # The 2021 DTM surveyed an open worksite. It extends beyond the restored
    # hall to both sides of the south court. Join the surviving paving at the
    # north service street and the south apron, blending outside the pit.
    x,z = np.meshgrid(np.arange(247, 350), np.arange(-1178, -1052))
    edge = np.minimum.reduce([x-257, 342-x, z+1164, -1059-z])
    w = np.clip(edge/12., 0, 1)
    w *= w*(3-2*w)
    apron = np.interp(z, [-1152,-1138,-1120,-1103,-1072],
                         [2.43, 2.64, 2.53, 2.55, 2.73])
    apron = np.minimum(2.81,apron+.002*(x-280))
    # Do not lower existing streets or the higher eastern plaza.
    area = np.s_[-1178-Z0:-1052-Z0, 247-X0:350-X0]
    a = land.h[area]
    land.put(area, a+np.maximum(apron-a, 0.)*w)
