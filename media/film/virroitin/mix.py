"""Play, mix and measure the trailer score. Run from the root: .venv/bin/python media/film/virroitin/mix.py

Writes five stems and their exact sum to .local/trailer-score, with an M4A preview.
"""
import argparse
import json
import multiprocessing
import os
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import score
from score import BAR, BEAT, LENGTH, STEMS, place
from band import RATE, ROOT, np, studio
from scipy import signal
from scipy.io import wavfile
from scipy.ndimage import minimum_filter1d

OUT = ROOT/'.local'/'trailer-score'
TARGET = -14.
BREATHS = 7, 39  # Bars that open after half a beat of nothing.
OUTRO = RATE  # Samples of the last fade.
CEILING = 10**(-1.6/20)  # Room for the AAC preview under the -1 dBTP limit.
LEVEL = dict(drums=.84, bass=1.5, harmony=1.25, lead=1.25, effects=1.6)
ROOM = dict(drums=(.9, 1.), bass=(.6, 0.), harmony=(2.4, .9), lead=(2., 1.), effects=(2.6, 1.))
# (bar, open): how much of the full band is heard over its own low-passed copy.
SHADE = [(1, 1), (22.9, 1), (23, .0), (24, .05), (27, .75), (27.7, 1), (49, 1)]
# (bar, dB): section balance after the parts are set.
RIDE = dict(
    drums=[(1, 0), (6.9, 1), (7, 0), (17, 0), (17, -3), (21, 0), (39, 0), (39, 1.5), (47, 1.5), (49, 0)],
    bass=[(1, 0), (17, 0), (17, -2), (21, 0), (23, 0), (23, 1), (28, 1), (28, 0), (31, 0), (31, -1), (37, 0), (39, 0), (39, 1.5), (49, 1)],
    harmony=[(1, 1), (6.9, 2), (7, 0), (23, 0), (23, 2), (28, 2), (28, 0), (31, 0), (31, -1), (37, 1), (39, 1), (39, 1.5), (49, 1.5)],
    lead=[(1, 0), (6.9, 1), (7, 0), (28, 0), (28, -5), (30, -5), (30, 0), (31, 0), (31, -6.5), (37, -5), (39, -2), (39, 1.5), (49, 1)],
    effects=[(1, -1), (7, -1), (7, 0), (49, 0)])


def ramp(points):
    """Interpolate bar-numbered points over the piece."""
    bars, values = zip(*points)
    marks = np.arange(0, LENGTH+480, 480)
    y = np.interp(marks/BAR+1, np.array(bars)+np.arange(len(bars))*1e-6, values)
    return np.interp(np.arange(LENGTH), marks, y)


def sections(x, *args):
    return signal.sosfiltfilt(signal.butter(*args, fs=RATE, output='sos'), x, axis=0)


def compress(x, threshold, ratio, attack=.006, release=.11):
    """Linked feed-forward compression, evaluated every 32 samples."""
    level = np.abs(x).max(1)[:len(x)//32*32].reshape(-1, 32).max(1)
    up, down = (np.exp(-32/RATE/s) for s in (attack, release))
    state, out = 0., np.empty(len(level))
    for i, value in enumerate(level.tolist()):
        k = up if value > state else down
        state = k*state+(1-k)*value
        out[i] = state
    gain = np.minimum(1, (np.maximum(out, 1e-6)/threshold)**(1/ratio-1))
    return x*np.interp(np.arange(len(x)), np.arange(len(gain))*32, gain)[:, None]


def pump(depth):
    """Make way for each kick, then swell back within a sixteenth or so."""
    duck = np.zeros(LENGTH)
    t = np.arange(round(.2*RATE))/RATE
    shape = np.minimum(1, t/.003)*np.exp(-np.maximum(0, t-.02)/.05)
    for at, v in score.kicks():
        n = min(len(shape), LENGTH-at)
        duck[at:at+n] = np.maximum(duck[at:at+n], v*shape[:n])
    return (1-depth*duck)[:, None]


def perform(name):
    os.nice(5)
    start = time.time()
    stem = score.PLAYERS[name]()
    x = stem.dry
    decay, wet = ROOM[name]
    if wet:
        send = sections(stem.send, 2, 210 if name != 'effects' else 120, 'highpass')
        rng = np.random.default_rng(48)
        for c in range(2):
            source = send[:, c]*.7+send[:, 1-c]*.3
            x[:, c] += wet*2.*signal.oaconvolve(source, studio.room(rng, c, decay))[:LENGTH]
    if name == 'drums':
        x = np.tanh(1.15*compress(x, .5, 2.4, .012, .09))
        x += .35*sections(x, 1, 6500, 'highpass')
    elif name == 'bass':
        x = compress(x, .32, 3.2, .01, .12)*pump(.5)
        x = sections(x, 2, 30, 'highpass')
        x -= .32*sections(x, 1, [170, 330], 'bandpass')
        x = np.repeat(x.mean(1)[:, None], 2, 1)
    elif name == 'harmony':
        x = sections(x, 2, 105, 'highpass')
        x -= .3*sections(x, 1, [210, 430], 'bandpass')
        x = compress(x, .3, 2)*pump(.24)
    elif name == 'lead':
        x = compress(sections(x, 2, 95, 'highpass'), .36, 2.2)*pump(.1)
    else:
        x = compress(sections(x, 2, 26, 'highpass'), .5, 2)
    if name in ('drums', 'harmony'):
        shade = ramp(SHADE)[:, None]
        x = x*shade+(1-shade)*sections(x, 1, 1500 if name == 'drums' else 1100)
    x = x*(LEVEL[name]*10**(ramp(RIDE[name])/20))[:, None]
    # A breath before each drop, and silence by the last frame.
    for bar in BREATHS:
        stop = place(bar)
        cut = stop-BEAT//2
        x[cut-240:cut] *= np.linspace(1, 0, 240)[:, None]
        # Reopen just before the bar so a player who leans ahead keeps the start of the note.
        x[cut:stop-240] = 0
        x[stop-240:stop] *= np.linspace(0, 1, 240)[:, None]
    x[-OUTRO:] *= np.cos(np.linspace(0, np.pi/2, OUTRO))[:, None]**2
    x[:48] *= np.linspace(0, 1, 48)[:, None]
    np.save(OUT/f'{name}.npy', x.astype('f4'))
    return name, round(time.time()-start, 1)


def measure(path):
    return studio.measure(path)


def true_peaks(x):
    """Largest 4x oversampled magnitude in each block of 16 samples."""
    return np.abs(signal.resample_poly(x, 4, 1, axis=0)).max(1).reshape(-1, 64).max(1)


def limiter(peaks, drive):
    """Look-ahead gain: one curve shared by every stem, so the stems still sum to the mix."""
    look = 12  # Four milliseconds.
    need = np.minimum(1, CEILING/np.maximum(peaks*drive, 1e-9))
    k = np.exp(-16/(RATE*.06))
    out, state = [], 0.
    for value in (1-minimum_filter1d(need, 2*look+3)).tolist():
        state = max(value, k*state)
        out.append(state)
    window = signal.windows.hann(2*look+1)
    smooth = np.convolve(np.pad(out, look, 'edge'), window/window.sum(), 'valid')
    return drive*(1-np.interp(np.arange(LENGTH), np.arange(len(smooth))*16+8, smooth))


def save(name, x):
    path = OUT/f'{name}.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-', '-c:a', 'pcm_s24le', path],
                   input=x.astype('<f4').tobytes(), check=True)
    return path


def master():
    raw = {name: np.load(OUT/f'{name}.npy').astype(float) for name in STEMS}
    total = sum(raw.values())
    peaks = true_peaks(total)
    drive = .5
    for _ in range(4):
        gain = limiter(peaks, drive)
        wavfile.write(OUT/'trial.wav', RATE, (total*gain[:, None]).astype('f4'))
        loud, _, peak = measure(OUT/'trial.wav')
        if abs(TARGET-loud) < .05:
            break
        drive *= 10**((TARGET-loud)/20)
    (OUT/'trial.wav').unlink()
    stems = {name: (x*gain[:, None]).astype('f4') for name, x in raw.items()}
    files = {f'virroitin-{name}': x for name, x in stems.items()} | {'virroitin-mix': sum(stems.values())}
    with ThreadPoolExecutor(4) as pool:
        mix = list(pool.map(save, files, files.values()))[-1]
    for name in STEMS:
        (OUT/f'{name}.npy').unlink()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', mix, '-c:a', 'aac', '-b:a', '256k', '-metadata', 'title=Virroitin',
                    '-metadata', 'album=RATIKKA', '-movflags', '+faststart', OUT/'virroitin-preview.m4a'], check=True)
    # gain/drive never exceeds one, so its minimum is the deepest limiting.
    reduction = 20*np.log10(gain/drive)
    return dict(zip(('lufs', 'lra', 'dbtp'), measure(mix)), drive_db=round(float(20*np.log10(drive)), 2),
                limited_max_db=round(float(reduction.min()), 2), limited_share=round(float((reduction < -1).mean()), 3))


def table():
    rows = ['| Sound | Bar.beat | Frame | Seconds | Length, beats | Note |', '| --- | ---: | ---: | ---: | ---: | --- |']
    for c in score.cues():
        beat = float(c['beat'])
        rows.append(f"| {c['sound']} | {c['bar']}.{beat:g} | {c['frame']:g} | {c['at']/RATE:.3f} | {c['beats']} | {c['note']} |")
    return '\n'.join(rows)+'\n'


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cues', action='store_true', help='print the effects table with frame numbers and stop')
    if parser.parse_args().cues:
        print(table())
        raise SystemExit
    OUT.mkdir(parents=True, exist_ok=True)
    began = time.time()
    with multiprocessing.Pool(len(STEMS)) as pool:
        for done in pool.imap_unordered(perform, STEMS):
            print(*done, 's', flush=True)
    result = master()
    (OUT/'cues.md').write_text(table())
    (OUT/'master.json').write_text(json.dumps(result, indent=2)+'\n')
    print(result, round(time.time()-began, 1), 's')
