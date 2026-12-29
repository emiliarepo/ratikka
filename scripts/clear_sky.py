"""Print the rows of a clear day for `DAY` in src/render/daylight.ts: python3 scripts/clear_sky.py

Sunlight is scattered by air, by haze of optical depth 0.07, as over Helsinki on a crisp day, and taken up by ozone, in twelve
colours of light. All orders of scattering count, the higher ones as if they came from everywhere (Hillaire 2020). The
rest of the script fits the sky of src/render/sky.ts to the result, to about a sixth of a stop. Needs numpy and scipy.
"""
import numpy as np
from scipy.optimize import least_squares

HAZE, LEVEL = .07, 2.4
GROUND, TOP = 6360., 6420.
LIGHT = np.linspace(405, 685, 12)
AIR = 13.558e-3 * (550 / LIGHT) ** 4.05
MIE = HAZE * (LIGHT / 550) ** -1.3 / 1.3
# Absorption of ozone from 400 nm, every 20 nm, per km in the middle of its layer.
OZONE = np.interp(LIGHT, 400 + 20 * np.arange(15), np.array(
    [.082, .296, .85, 1.97, 4.16, 7.95, 11.5, 16.6, 22.9, 23.6, 27., 20.1, 14.3, 9.95, 6.49]) * 1e-4)
WEIGHT = np.array([.2126, .7152, .0722])
ALBEDO, KEPT = .2, .93


def to_rgb():
    """From light of the twelve colours to linear sRGB, with the matching functions of Wyman (2013)."""
    bump = lambda m, a, b: np.exp(-.5 * ((LIGHT - m) * np.where(LIGHT < m, a, b)) ** 2)
    xyz = np.stack([.362 * bump(442, .0624, .0374) + 1.056 * bump(599.8, .0264, .0323) - .065 * bump(501.1, .049, .0382),
                    .821 * bump(568.8, .0213, .0247) + .286 * bump(530.9, .0613, .0322),
                    1.217 * bump(437, .0845, .0278) + .681 * bump(459, .0385, .0725)])
    xyz *= 1 / (LIGHT ** 5 * (np.exp(1.4388e7 / (LIGHT * 5800)) - 1))
    return np.array([[3.2406, -1.5372, -.4986], [-.9689, 1.8758, .0415], [.0557, -.2040, 1.0570]]) @ (xyz / xyz[1].sum())


RGB = to_rgb().T


def matter(height):
    """What scatters by air, what by haze, and all that is lost, per km."""
    air = AIR * np.exp(-height / 8)[..., None]
    haze = MIE * np.exp(-height / 1.3)[..., None]
    return air, haze, air + haze + OZONE * np.maximum(0, 1 - abs(height - 25) / 15)[..., None]


def path(height, up, steps, power):
    """Whether a ray meets the ground, how long it is, and the middle and length of its steps."""
    r = GROUND + height
    inner = (r * up) ** 2 - r * r + GROUND ** 2
    ground = (up < 0) & (inner > 0)
    whole = np.where(ground, -r * up - np.sqrt(np.maximum(0, inner)), -r * up + np.sqrt((r * up) ** 2 - r * r + TOP ** 2))
    edge = (np.arange(steps + 1) / steps) ** power
    return r, ground, whole, (edge[1:] + edge[:-1]) / 2, np.diff(edge)


def through(height, up, steps=14):
    """The share of the sun that gets down to a place."""
    r, ground, whole, middle, span = path(height, up, steps, 2)
    d = whole[..., None] * middle
    high = np.sqrt(r[..., None] ** 2 + d * d + 2 * r[..., None] * up[..., None] * d) - GROUND
    depth = (matter(np.maximum(high, 0))[2] * (whole[..., None] * span)[..., None]).sum(-2)
    return np.exp(-depth) * ~ground[..., None]


def march(up, sun, cosine, height=.02, steps=36, more=None):
    """The light that comes in along a ray. Without `more` it is the second order, and what an even glow would add."""
    r, ground, whole, middle, span = path(height, up, steps, 2.2)
    seen, left, even = (np.full(up.shape + LIGHT.shape, v) for v in (0., 1., 0.))
    for at, size in zip(middle, span):
        d = whole * at
        far = np.sqrt(r * r + d * d + 2 * r * up * d)
        high, low = np.maximum(0, far - GROUND), (r * sun + d * cosine) / far
        air, haze, lost = matter(high)
        kept = np.exp(-lost * (whole * size)[..., None])
        part = left * (1 - kept) / np.maximum(lost, 1e-9)
        lit = through(high, low)
        if more is None:
            seen += part * (air + KEPT * haze) * lit / (4 * np.pi)
        else:
            rayleigh = 3 / (16 * np.pi) * (1 + cosine ** 2)
            forward = 3 / (8 * np.pi) * (1 - .76 ** 2) * (1 + cosine ** 2) / ((2 + .76 ** 2) * (1 + .76 ** 2 - 1.52 * cosine) ** 1.5)
            seen += part * (lit * (air * rayleigh[..., None] + KEPT * haze * forward[..., None]) + (air + KEPT * haze) * more(high, low))
        even += part * (air + KEPT * haze)
        left = left * kept
    if more is None:
        far = np.sqrt(r * r + whole ** 2 + 2 * r * up * whole)
        low = (r * sun + whole * cosine) / far
        seen += (ground * np.maximum(low, 0))[..., None] * left * through(np.zeros_like(low), low) * ALBEDO / np.pi
    return seen, even


def all_orders():
    """The light of every further order at a height and a height of the sun."""
    heights = np.array([0, .5, 1.5, 3, 6, 10, 20, 40.])
    suns = np.sin(np.radians([-8, -3, 1, 3, 6, 10, 18, 30, 50, 90.]))
    k = np.arange(48) + .5
    up, turn = 1 - k / 24, k * 2.399963
    table = np.zeros((len(heights), len(suns), len(LIGHT)))
    for i, height in enumerate(heights):
        for j, sun in enumerate(suns):
            cosine = up * sun + np.sqrt(1 - up * up) * np.sqrt(1 - sun * sun) * np.cos(turn)
            seen, even = march(up, np.full(48, sun), cosine, height, 14)
            table[i, j] = seen.mean(0) / (1 - even.mean(0))

    def at(height, sun):
        a, b = np.interp(height, heights, np.arange(len(heights))), np.interp(sun, suns, np.arange(len(suns)))
        i, j = np.minimum(a.astype(int), len(heights) - 2), np.minimum(b.astype(int), len(suns) - 2)
        u, v = (a - i)[..., None], (b - j)[..., None]
        return (table[i, j] * (1 - u) + table[i + 1, j] * u) * (1 - v) + (table[i, j + 1] * (1 - u) + table[i + 1, j + 1] * u) * v
    return at


def dome(degrees, height, side, more):
    """The sky at a height and an angle to the side of the sun."""
    up, sun = np.sin(np.radians(height)), np.sin(np.radians(degrees))
    cosine = up * sun + np.sqrt(1 - up * up) * np.sqrt(1 - sun * sun) * np.cos(np.radians(side))
    return march(up, np.full_like(up, sun), np.clip(cosine, -1, 1), more=more)[0] @ RGB


def daylight(degrees, more):
    """The sun and the whole sky on a surface that faces them."""
    up, side = [v.ravel() for v in np.meshgrid((np.arange(10) + .5) / 10, (np.arange(16) + .5) * 11.25, indexing='ij')]
    sky = dome(degrees, np.degrees(np.arcsin(up)), side, more)
    return (through(np.array([.02]), np.array([np.sin(np.radians(degrees))]), 40)[0] @ RGB, (sky * up[:, None]).mean(0) * 2 * np.pi)


def game(p, degrees, up, side):
    """The sky that sky.ts draws from a row, without the disc."""
    away, mid, top, near, wide, close = np.exp(p[:18]).reshape(6, 3)
    reach, climb = np.exp(p[18:])
    sun = np.radians(degrees)
    aside = 1 - (up * np.sin(sun) + np.sqrt(1 - up * up) * np.cos(sun) * np.cos(np.radians(side)))
    share = (1 - np.exp(-5.7 * up))[:, None]
    colour = (np.sqrt(away) * (1 - share) + np.sqrt(mid) * share) ** 2
    t = np.clip((up - .04) / .73, 0, 1)[:, None]
    colour += (top - colour) * t * t * (3 - 2 * t)
    colour += (near - colour) * ((np.cos(np.radians(side)) * .5 + .5) ** reach * np.exp(-climb * up))[:, None]
    return colour + wide * np.exp(-3 * aside)[:, None] + close * np.exp(-30 * aside)[:, None], aside


def main():
    more = all_orders()
    sun, sky = daylight(45, more)
    white = sun * np.sin(np.radians(45)) + sky
    white /= WEIGHT @ white
    height, side = [v.ravel() for v in np.meshgrid([1, 3, 6, 10, 16, 24, 34, 46, 60, 76.], [0, 8, 18, 32, 50, 75, 105, 140, 180.], indexing='ij')]
    up, weight = np.sin(np.radians(height)), np.sqrt(np.cos(np.radians(height)) + .15)[:, None]
    start = np.concatenate([np.log([.8, 1, 1.1, .4, .6, .9, .25, .4, .75, 1.2, 1.2, 1.2, .2, .2, .2, .6, .6, .6]), np.log([3, 5.5])])
    noon = None
    for degrees in (52, 40, 30, 20, 14):
        sun, sky = (v / white for v in daylight(degrees, more))
        unit = WEIGHT @ sky
        wanted = dome(degrees, height, side, more) / white / unit * np.pi
        keep = game(start, degrees, up, side)[1] > .006
        error = lambda p: np.log2(np.maximum(game(p, degrees, up, side)[0], 1e-5) / np.maximum(wanted, 1e-5))
        p = least_squares(lambda p: (error(p) * weight)[keep].ravel(), start, max_nfev=120).x
        # Expose for a street with light walls: mostly for the wall in the sun, and a little for the road.
        power, tilt = WEIGHT @ sun / unit, np.radians(degrees)
        bright = .06 * (power * np.sin(tilt) + 1) + .42 * (power * np.cos(tilt) + .5)
        noon = noon or bright
        level = LEVEL * noon / bright
        away, mid, top, near, wide, close = np.exp(p[:18]).reshape(6, 3) * level / np.pi
        near, close = (v * min(1, most * level / np.pi / (WEIGHT @ v)) for v, most in ((near, 4.5), (close, 5)))
        row = [sun / unit * level, sky / unit * level, top, mid, away, near, wide, close]
        print(f"  [{degrees},{','.join('[' + ','.join(f'{x:.3g}' for x in v) + ']' for v in row)},{np.exp(p[18]):.1f},{np.exp(p[19]):.1f}],"
              f"  // off by {np.sqrt((error(p)[keep] ** 2).mean()):.2f} stops")


if __name__ == '__main__':
    main()
