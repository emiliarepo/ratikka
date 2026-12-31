"""Does a film flash more than three times a second? .venv/bin/python qa/flashes.py FILM...

After WCAG 2.3.1: pairs of opposite changes of relative luminance by a tenth or more, the darker side under .8, over a
quarter of a field of 341 x 256 in a picture of 1024 x 768. `swings` is stricter with slow light and blind to bars that
rush past: pairs of opposite changes of the mean light of such a field by .025, which is what a flash makes at least.
"""
from fractions import Fraction
from math import ceil
import subprocess
import sys

import numpy as np

W, H = 96, 54
FW, FH = round(W*341/1024), round(H*256/768)


def light(film):
    rate = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=r_frame_rate', '-of', 'csv=p=0', str(film)], stdout=subprocess.PIPE, text=True, check=True).stdout
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(film), '-vf', f'scale={W}:{H}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE, check=True).stdout
    a = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)/255
    return float(Fraction(rate.strip().strip(','))), np.where(a <= .04045, a/12.92, ((a+.055)/1.055)**2.4) @ np.array([.2126, .7152, .0722])


def fields(m):
    """The mean of every field in a picture."""
    s = np.pad(m.astype(float).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    return (s[FH:, FW:]-s[:-FH, FW:]-s[FH:, :-FW]+s[:-FH, :-FW])/(FW*FH)


def most(events, fps):
    """The most pairs in one second."""
    c = np.cumsum(events, 0, dtype=np.int32)
    per, w = c.copy(), round(fps)
    per[w:] -= c[:-w]
    return per.reshape(len(per), -1).max()/2


def leaps(mean, most=.1):
    """Pictures whose mean light is more than `most` away from that of the one before, as a share of the brighter one."""
    mean = np.asarray(mean, float)
    change = np.abs(np.diff(mean))/np.maximum(np.maximum(mean[1:], mean[:-1]), 1e-6)
    return [(int(i)+1, round(float(change[i]), 3)) for i in np.flatnonzero(change > most)]


def flashes(film):
    fps, l = light(film)
    # Rounded up, or a film of 24 pictures a second would pass where the same ride at 30 fails.
    near = ceil(fps*.05)
    lo, hi, ups, downs, side, events = l[0].copy(), l[0].copy(), [], [], 0, []
    for v in l:
        lo, hi = np.minimum(lo, v), np.maximum(hi, v)
        up, down = (v-lo >= .1) & (lo < .8), (hi-v >= .1) & (v < .8)
        lo, hi = np.where(up | down, v, lo), np.where(up | down, v, hi)
        # Changes within 50 ms of each other count as together.
        ups, downs = (ups+[up])[-near:], (downs+[down])[-near:]
        a, b = fields(np.any(ups, 0)), fields(np.any(downs, 0))
        u, d = (a >= .25) & (side <= 0) & (a > b), (b >= .25) & (side >= 0) & (b > a)
        events.append(u | d)
        side = np.where(u, 1, np.where(d, -1, side))
    mean = np.array([fields(v) for v in l])
    lo, hi, side, swings = mean[0].copy(), mean[0].copy(), np.zeros(mean[0].shape), []
    for v in mean:
        lo, hi = np.minimum(lo, v), np.maximum(hi, v)
        up, down = (v-lo >= .025) & (side <= 0), (hi-v >= .025) & (side >= 0)
        # While it goes on in the same way, keep the far end.
        lo, hi = np.where(up | (side > 0) & (v >= hi), v, lo), np.where(down | (side < 0) & (v <= lo), v, hi)
        swings.append(up | down)
        side = np.where(up, 1, np.where(down, -1, side))
    f, s = float(most(np.array(events), fps)), float(most(np.array(swings), fps))
    return dict(flashes=f, swings=s, over=f > 3 or s > 3)


if __name__ == '__main__':
    for film in sys.argv[1:]:
        print(film, flashes(film))
