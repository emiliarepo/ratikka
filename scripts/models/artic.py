"""The Artic from outside. So far a round lamp of its front, looking towards negative Z from the middle of its glass."""
import math

from kit import lathe

LOOKS = {
    'lamp': dict(parts=['headlamp'], eye=(.2, .1, -.42), aim=(0, 0, .01), fov=36),
    'lamp-far': dict(parts=['headlamp'], level=1, eye=(.2, .1, -.42), aim=(0, 0, .01), fov=36),
}
REACH = .06
OUT = (0, 0, -1)


def ring(middle, thick, n=8):
    """Half a round lip, from its outer foot over the top to its inner foot."""
    return [(middle+thick*math.cos(math.pi*i/n), thick*math.sin(math.pi*i/n)) for i in range(n+1)]


def headlamp(steps):
    """A lamp of radius 1 dm, for the game to scale: a rubber seat, a turned metal ring, a deep bowl with ribs, and the light at its end."""
    seat = lathe([(.1, -.012), (.1, .002), (.094, .008), (.087, .009)], 'rubber', OUT, steps=steps)
    rim = lathe([(r, h+.009) for r, h in ring(.081, .0065)], 'steel', OUT, steps=steps)
    # Steps in the bowl catch the light of the lamp one after the other.
    bowl = [(.0745, .009)]
    for i in range(5):
        r, h = .0725-.0075*i, -.001-.0085*i
        bowl += [(r, h), (r-.0016, h-.0048), (r-.0058, h-.0066)]
    bowl += [(.031, -.045), (.0285, -.046)]
    mirror = lathe(bowl, 'mirror', OUT, steps=steps)
    holder = lathe([(.0285, -.046), (.0285, -.036), (.0262, -.0335)], 'steel', OUT, steps=steps)
    glow = lathe([(.0262, -.0335), (.022, -.0282), (.0145, -.0246), (.0065, -.023), (0, -.0226)], 'light', OUT, steps=steps)
    return [seat, rim, mirror, holder, glow]


def shapes():
    near = headlamp(40)
    return {'headlamp': [near, headlamp(16)]}
