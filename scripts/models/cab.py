"""What the desks of all cabs share: the frames of their code, screws, and small sums."""
import math

from mathutils import Matrix

from kit import lathe, mirrored, move


def frame(at, tilt, turn=0):
    """The same frames as in the code of the cabs: tilted around the axis across the car, then turned around the upright one."""
    return Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Y') @ Matrix.Rotation(tilt, 4, 'X')


def put(o, matrix):
    o.data.transform(matrix)
    return o


def mixed(a, b, t):
    return a+(b-a)*t


def smooth(low, high, x):
    t = min(1, max(0, (x-low)/(high-low)))
    return t*t*(3-2*t)


def both(make):
    """A shape for the right, and its mirror image for the left."""
    right = make()
    return [right, mirrored(right)]


def spread(low, high, step):
    n = max(1, round((high-low)/step))
    return [mixed(low, high, i/n) for i in range(n+1)]


def screw(at, r=.0034):
    """The head of a socket screw, with its hexagon."""
    head = lathe([(r, -.001), (r, .0009), (r-.0005, .0014), (.0021, .0014), (.0018, .0011)], 'screw', (0, 0, 1), steps=16)
    socket = lathe([(.0019, .0012), (.0017, -.0004), (0, -.0004)], 'hole', (0, 0, 1), steps=6)
    return [move(o, (at[0], at[1], at[2] if len(at) > 2 else 0)) for o in (head, socket)]
