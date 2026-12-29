"""Find in a sound what an ear would mind and a level does not show: python3 -m qa.flaws FILE.wav...

Clicks: a sample that jumps far more than its neighbours do. Crackle: short spikes above 3 kHz that stand alone, like
a loose wire. Steady noise is 3 spiky and rain up to 5. Bare taps such as steps are more, so look where it comes from. Pumping: the hiss above 4 kHz ducks after a loud
moment below it. Tones: narrow peaks that stand still for over a second. Repeats: the same noise, or the same pattern
of loudness and colour, once more after 1 to 20 seconds.
"""
from argparse import ArgumentParser
import subprocess

import numpy as np

RATE = 48000


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-'],
                         stdout=subprocess.PIPE, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).T.astype(float)


def spectrum(x, n, hop):
    frames = np.lib.stride_tricks.sliding_window_view(x, n)[::hop]
    return np.abs(np.fft.rfft(frames*np.hanning(n), axis=1))**2/(n*n*.09)+1e-14


def clicks(x):
    """Jumps of at least -50 dB that stand out twelve times from the steps of the 5 ms around them."""
    step = np.abs(np.diff(x))
    block = 240
    whole = step[:len(step)//block*block].reshape(-1, block)
    usual = np.maximum.reduce([np.roll(np.percentile(whole, 90, axis=1), k) for k in (-1, 0, 1)])
    top = whole.max(axis=1)
    return [(round(float(i*block/RATE), 2), round(20*float(np.log10(top[i])), 1), round(float(top[i]/usual[i]), 1))
            for i in np.flatnonzero((top > .003) & (top > 12*usual))]


def crackle(x):
    """How spiky it is above 3 kHz, and how many spikes a second stand 12 dB above the tenth of a second around them."""
    whole, hz = np.fft.rfft(x), np.fft.rfftfreq(len(x), 1/RATE)
    whole[(hz < 3000) | (hz > 16000)] = 0
    y = np.fft.irfft(whole, len(x))
    halves = y[:len(y)//24000*24000].reshape(-1, 24000)**2
    power = y[:len(y)//96*96].reshape(-1, 96)
    level = np.sqrt((power**2).mean(axis=1))+1e-9
    around = np.median(np.lib.stride_tricks.sliding_window_view(np.pad(level, 25, mode='edge'), 51), axis=1)
    alone = (level > 4*around) & (level >= np.roll(level, 1)) & (level > np.roll(level, -1))
    return (round(float(np.median((halves**2).mean(axis=1)/(halves.mean(axis=1)**2+1e-20))), 1),
            round(float(alone.sum()/(len(x)/RATE)), 1))


def pumping(x):
    """How much the hiss falls while the rest is loud, in dB, and when it is worst."""
    power, hz = spectrum(x, 2048, 480), np.fft.rfftfreq(2048, 1/RATE)
    low, high = (10*np.log10(power[:, (hz > a) & (hz < b)].sum(axis=1)) for a, b in ((30, 1500), (5000, 12000)))
    smooth = np.convolve(low, np.ones(100)/100, 'same')
    loud = np.flatnonzero((low > smooth+7) & (low == np.maximum.reduce([np.roll(low, k) for k in range(-20, 21)])))
    dips = [(float(np.median(high[i+6:i+26])-np.median(high[i-40:i-10])), round(i*.01, 1)) for i in loud if 40 < i < len(high)-140]
    return (len(dips), round(float(np.median([d for d, _ in dips])), 1), float(min(dips)[1])) if dips else (0, 0, None)


def tones(x):
    """Peaks 12 dB above what is around them that keep their pitch: Hz, from, seconds, dB above the rest."""
    n, hop = 8192, 4096
    level = 10*np.log10(spectrum(x, n, hop))
    pad = np.pad(level, ((0, 0), (24, 24)), mode='edge')
    around = np.median(np.lib.stride_tricks.sliding_window_view(pad, 49, axis=1), axis=2)
    above = level-around
    peak = (above > 12) & (level >= np.roll(level, 1, axis=1)) & (level >= np.roll(level, -1, axis=1)) & (level > -85)
    found, running = [], {}
    for t, row in enumerate(peak):
        now = {}
        for k in np.flatnonzero(row[8:])+8:
            # A pitch that glides away from where it began is a new one.
            start, first, best = next((r for r in running.values() if abs(k-r[1]) <= 1+r[1]*.004), (t, k, 0))
            now[first] = (start, first, max(best, above[t, k]))
        running, over = now, [r for key, r in running.items() if key not in now]
        found += [(first, start, t, best) for start, first, best in over]
    found += [(first, start, len(peak), best) for start, first, best in running.values()]
    found = [(round(k*RATE/n), round(a*hop/RATE, 1), round((b-a)*hop/RATE, 1), round(float(best)))
             for k, a, b, best in found if (b-a)*hop/RATE > 1]
    return sorted(found, key=lambda f: -f[2]*f[3])


def repeats(x):
    """The strongest return of the same samples and of the same pattern: how alike from 0 to 1, after how many seconds."""
    n = 2**int(np.ceil(np.log2(2*len(x))))
    y = np.diff(x, prepend=0)
    same = np.fft.irfft(np.abs(np.fft.rfft(y, n))**2)
    samples = np.abs(same[RATE//2:min(len(x)//2, 20*RATE)])/same[0]
    power, hz = spectrum(x, 1024, 960), np.fft.rfftfreq(1024, 1/RATE)
    edges = np.geomspace(80, 14000, 19)
    bands = np.stack([10*np.log10(power[:, (hz >= a) & (hz < max(b, a+50))].sum(axis=1)) for a, b in zip(edges, edges[1:])], axis=1)
    # Slow changes are no pattern.
    slow = np.apply_along_axis(lambda b: np.convolve(np.pad(b, 50, mode='edge'), np.ones(101)/101, 'valid'), 0, bands)
    shape = bands-slow
    alike = np.array([np.sum(shape[lag:]*shape[:-lag])/np.sqrt(np.sum(shape[lag:]**2)*np.sum(shape[:-lag]**2))
                      for lag in range(20, min(len(shape)//2, 1000))])
    beat = [i for i in range(2, len(alike)-2) if alike[i] == alike[max(0, i-15):i+16].max()]
    best = sorted(beat, key=lambda i: -alike[i])[:3]
    return ((round(float(samples.max()), 3), round((int(samples.argmax())+RATE//2)/RATE, 2)),
            [(round(float(alike[i]), 2), round((i+20)*.02, 2)) for i in best])


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('files', nargs='+')
    for path in parser.parse_args().files:
        sides = read(path)
        x = sides.mean(axis=0)
        found = [c for side in sides for c in clicks(side)]
        power, hz = spectrum(x, 4096, 2048), np.fft.rfftfreq(4096, 1/RATE)
        share = power[:, hz > 3000].sum(axis=1)/power.sum(axis=1)
        print(path)
        print('  clicks', len(found), sorted(found, key=lambda c: -c[2])[:8])
        print('  crackle: spiky, spikes a second', crackle(sides[0]))
        print('  pumping: loud moments, usual fall in dB, second of the worst', pumping(x))
        print('  tones (Hz, from, seconds, dB)', tones(x)[:8])
        print('  above 3 kHz: usual and most share', round(float(np.median(share)), 2), round(float(share.max()), 2))
        print('  repeats: samples', *repeats(x))


if __name__ == '__main__':
    main()
