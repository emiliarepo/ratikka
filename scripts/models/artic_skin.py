"""The skin of the Artic in metres from the tip of its nose: Z runs aft, and the right side has positive X.

The windscreen lies where `face` in src/vehicles/artic/cab.ts has it, because the wipers and the desk are fitted to it.
"""
import math
from bisect import bisect

HALF = 1.212
MASK, BOW = 1.062, .221
#: Where the first door begins, and with it the straight side.
STRAIGHT = 1.885
#: The mask ends here, measured along its bow, and the corner after it is so wide.
EDGE, TURN = 0, .1

_far = [0.]
for _i in range(1, 401):
    _x = MASK*(_i-.5)/400
    _far.append(_far[-1]+math.hypot(1, 2*BOW*_x/MASK**2)*MASK/400)
EDGE = _far[-1]


def rake(y):
    """How far aft the middle of the windscreen has come at a height."""
    return .345*max(0, min(y, 3.015)-.97)+.84*max(0, y-3.015)


def narrow(y):
    """How far the side draws in under the floor and at the roof."""
    if y < .56:
        return .07*((.56-y)/.396)**1.4
    return .05*((y-2.88)/.48)**1.6 if y > 2.88 else 0


def cab(z):
    """Half the width of the cab, which tapers towards the front."""
    return HALF-.137*max(0, (STRAIGHT-z)/1.64)**1.8


def side(z, y):
    return cab(z)-narrow(y), y, z


def around(y):
    """The u at which the side begins after the corner is `EDGE+TURN`, and this is its Z."""
    return rake(y)+BOW+.075


def along(z, y):
    """The u of a place on the side."""
    return EDGE+TURN+z-around(y)


def bent(u):
    """The X on the mask that is u metres along its bow."""
    k = min(399, max(0, bisect(_far, u)-1))
    return MASK*(k+(u-_far[k])/(_far[k+1]-_far[k]))/400


def nose(u, y):
    """The skin from the middle of the front around the corner to the side."""
    a, s = abs(u), 1 if u >= 0 else -1
    if a <= EDGE:
        x = bent(a)
        return s*x*(1-narrow(y)/MASK), y, rake(y)+BOW*(x/MASK)**2
    z1 = around(y)
    if a >= EDGE+TURN:
        x, y, z = side(z1+a-EDGE-TURN, y)
        return s*x, y, z
    # A bend that leaves the mask as it runs and meets the side as that runs.
    x0, z0 = MASK-narrow(y), rake(y)+BOW
    x1 = cab(z1)-narrow(y)
    lean = (cab(z1+.01)-cab(z1-.01))/.02
    rise = 2*BOW/MASK
    # Where the two directions cross.
    k = ((x1-x0)-lean*(z1-z0))/(1-lean*rise)
    xm, zm = x0+k, z0+k*rise
    t = (a-EDGE)/TURN
    p, q, r = (1-t)**2, 2*t*(1-t), t*t
    return s*(p*x0+q*xm+r*x1), y, p*z0+q*zm+r*z1
