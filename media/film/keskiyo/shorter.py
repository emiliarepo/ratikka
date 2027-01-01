"""Shorten a finished render by whole bars: FULL.m4a CUES.json OUT.m4a. Which bars stay is SHORT in form.py.

Nothing is played again. At a seam the sound changes over in 15 ms around the first beat, and the hall goes on ringing with what
was there before: the last second of the bar, through a soft echo of the same colour. Its cues go to OUT.json.
"""
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy.signal import fftconvolve

import form

RATE, FADE, RING = 48000, .015, 1.1


def load(path):
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', path, '-ac', '2', '-ar', str(RATE), '-f', 'f32le', '-'])
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)


def at(bar):
    return round(form.moment(bar)['picture']*RATE/60)


def hall():
    """An echo that falls by 60 dB in 1.1 s and gets darker on the way: one for each ear."""
    t, rng = np.arange(round(RING*RATE))/RATE, np.random.default_rng(12)
    noise = rng.normal(size=(len(t), 2))
    soft = fftconvolve(noise, np.hanning(25)[:, None]/12, mode='same', axes=0)
    dark = np.minimum(1, t/.5)[:, None]
    out = (noise*(1-dark)+soft*dark)*np.exp(-6.9*t/RING)[:, None]*np.minimum(1, t/.012)[:, None]
    return out/np.sqrt((out**2).sum(0))


def ringing(before, level=-15):
    """What the hall still holds of the sound after it has stopped, `level` dB under it at first."""
    tail = fftconvolve(before, hall(), axes=0)[len(before):]
    loud = np.sqrt((before[-RATE//4:]**2).mean()+1e-12)
    first = np.sqrt((tail[:RATE//10]**2).mean()+1e-12)
    return tail*min(1, loud*10**(level/20)/first)


def shorten(sound, runs):
    """Join the runs of bars (first, last). The last one may end half-way, and fades there."""
    half = round(FADE*RATE/2)
    length = sum(at(b)-at(a) for a, b in runs)
    out, here = np.zeros((length+RATE*2, 2)), 0
    ramp = np.sin(np.linspace(0, np.pi/2, 2*half))[:, None]
    for i, (a, b) in enumerate(runs):
        low, high = at(a), at(b)
        first, last = (half if i else 0), (half if i < len(runs)-1 else 0)
        part = sound[low-first:high+last].copy()
        if first:
            part[:2*half] *= ramp
        if last:
            part[-2*half:] *= ramp[::-1]
        out[here-first:here-first+len(part)] += part
        here += high-low
        if last:
            tail = ringing(sound[high-RATE:high])
            out[here:here+len(tail)] += tail[:len(out)-here]
    out = out[:length]
    fade = round(.5*RATE)
    out[-fade:] *= np.cos(np.linspace(0, np.pi/2, fade))[:, None]**2
    return out


def write(sound, path):
    peak = abs(sound).max()
    print('peak', round(20*np.log10(peak), 2), 'dB')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-', '-af', 'alimiter=limit=0.84:level=0:attack=2:release=40', '-c:a', 'aac', '-b:a', '256k', path],
                   input=sound.astype(np.float32).tobytes(), check=True)


if __name__ == '__main__':
    full, cues, out = map(Path, sys.argv[1:4])
    write(shorten(load(full), form.runs()), out)
    short = form.shorter(json.loads(cues.read_text(encoding='utf8')))
    out.with_suffix('.json').write_text(json.dumps(short, ensure_ascii=False, indent=1)+'\n', encoding='utf8', newline='\n')
