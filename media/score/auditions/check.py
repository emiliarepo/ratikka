"""Measure an audition and draw it. nice -n 15 .venv/bin/python media/score/auditions/check.py 1-tango [REFERENCE.wav ...]

The picture holds a log-frequency spectrogram, written against measured chroma, loudness and the melody's audibility.
"""
import json
import pickle
import subprocess
import sys

from desk import OUT, RATE, filt, np, signal, studio
from PIL import Image, ImageDraw

BANDS = [('sub', 30, 60), ('bass', 60, 150), ('warm', 150, 400), ('body', 400, 1000), ('mid', 1000, 2000), ('harsh', 2000, 5000), ('air', 5000, 12000)]
SLOW = 24000


def read(path):
    raw = subprocess.check_output([studio.FF, '-loglevel', 'error', '-i', str(path), '-ac', '2', '-ar', str(RATE), '-f', 'f32le', '-'])
    return np.frombuffer(raw, '<f4').reshape(-1, 2).astype(float)


def balance(x):
    """Share of K-less energy by band in dB, relative to the total."""
    f, power = signal.welch(x.mean(1), RATE, nperseg=16384)
    total = power[(f > 30) & (f < 12000)].sum()
    return [10*np.log10(power[(f >= a) & (f < b)].sum()/total+1e-9) for _, a, b in BANDS]


def loudness(x, seconds=1.):
    """K-weighted level per window."""
    k = signal.lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], x, axis=0)
    k = signal.lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], k, axis=0)
    n = round(seconds*RATE)
    k = k[:len(k)//n*n].reshape(-1, n, 2)
    return -.691+10*np.log10((k**2).mean(1).sum(1)+1e-10)


def clicks(x):
    """Samples that jump far beyond their neighbourhood in the band above 9 kHz."""
    y = np.abs(filt(x.mean(1), 9000, 'highpass', 4))
    hop = 256
    y = y[:len(y)//hop*hop].reshape(-1, hop)
    peak, usual = y.max(1), signal.medfilt(np.sqrt((y**2).mean(1)), 9)
    return np.flatnonzero((peak > .02) & (peak > 22*usual+1e-4))*hop/RATE


def spectrum(x, frames):
    """Magnitudes on a grid of quarter tones from 30 Hz to 10 kHz, one column per frame."""
    y = signal.resample_poly(x.mean(1), 1, RATE//SLOW)
    f, t, z = signal.stft(y, SLOW, nperseg=4096, noverlap=4096-len(y)//frames, boundary=None)
    keys = np.arange(24, 123, .5)
    z = np.abs(z)
    return keys, t, np.stack([np.interp(440*2**((keys-69)/12), f, column) for column in z.T], 1)


def chroma_match(log, stems, name):
    """Does a part sound the pitches written for it? Mean share of energy on written pitch classes, and the share a random tune would get."""
    f, t, z = signal.stft(stems[name], SLOW, nperseg=4096, noverlap=1024, boundary=None)
    use = (f > 90) & (f < 2000)
    pc = np.round(69+12*np.log2(f[use]/440)).astype(int) % 12
    power = np.abs(z[use])**2
    chroma = np.stack([power[pc == c].sum(0) for c in range(12)])
    written = np.zeros_like(chroma)
    for part, start, hold, key, *_ in log:
        if part == name:
            written[key % 12, (t > start+.03) & (t < start+max(hold, .08))] = 1
    on = (written.sum(0) > 0) & (chroma.sum(0) > np.percentile(chroma.sum(0), 30))
    share = (chroma*written).sum(0)[on].sum()/chroma[:, on].sum()
    return round(float(share), 2), round(float(np.mean([(chroma*np.roll(written, s, 0)).sum(0)[on].sum()/chroma[:, on].sum() for s in (1, 3, 6, 8)])), 2)


def main(name, references):
    x = read(OUT/f'{name}.mp3')
    with open(OUT/'check'/f'{name}.pickle', 'rb') as f:
        data = pickle.load(f)
    log, stems, bars = data['log'], data['stems'], data['bars']
    lufs, lra, peak = studio.measure(OUT/f'{name}.mp3')
    phone = filt(filt(x.mean(1, keepdims=True).repeat(2, 1), 380, 'highpass', 4), 7000, order=4)
    report = dict(seconds=round(len(x)/RATE, 1), lufs=lufs, range=lra, true_peak=peak, clipped=int((np.abs(x) > .999).sum()), clicks=clicks(x).round(2).tolist()[:20],
                  correlation=round(float(np.corrcoef(x.T)[0, 1]), 2), phone_loss=round(float(np.mean(loudness(phone, 5)-loudness(x, 5))), 1))
    print(json.dumps(report))
    print(' '*22+' '.join(f'{b:>6}' for b, *_ in BANDS))
    rows = {name: balance(x)} | {r.rsplit('/', 1)[-1][:21]: balance(read(r)) for r in references}
    for label, row in rows.items():
        print(f'{label:22}'+' '.join(f'{v:6.1f}' for v in row))
    # Tuning, timing and audibility per part.
    band = signal.butter(2, [300, 4000], 'bandpass', fs=SLOW, output='sos')
    def heard(y):
        y = signal.sosfilt(band, y)
        return 10*np.log10((y[:len(y)//SLOW*SLOW].reshape(-1, SLOW)**2).mean(1)+1e-10)
    level = heard(sum(stems.values()))
    for part, y in stems.items():
        notes = [n for n in log if n[0] == part]
        errors = np.array([n[5] for n in log if n[0].split(':')[0] == part])*1000
        own = heard(y)
        on = own > own.max()-22
        text = f'{part:12} {len(errors):4} notes, timing {errors.mean():5.1f} ± {errors.std():4.1f} ms, share of 300-4000 Hz when playing {np.median((own-level)[on]):5.1f} dB, sounding {on.mean()*100:3.0f}%'
        if notes and notes[0][3]:
            text += ', chroma on written notes {} (shifted {})'.format(*chroma_match(log, stems, part))
        print(text)
    curve = loudness(x, .5)
    keys, t, z = spectrum(x, 1300)
    db = 20*np.log10(z+1e-7)
    top = np.percentile(db, 99.95)
    grey = np.clip((db-top+62)/62, 0, 1)[::-1]
    colour = np.stack([255*np.clip(grey*2.2-.6, 0, 1), 255*np.clip(grey*1.5-.35, 0, 1)**1.2, 255*np.clip(grey*1.3, 0, 1)*(.35+.65*(grey > .5)*grey)], 2).astype('u1')
    tall = 460
    sheet = Image.new('RGB', (1400, 760), (14, 16, 22))
    sheet.paste(Image.fromarray(colour).resize((1360, tall)), (40, 0))
    pen = ImageDraw.Draw(sheet)
    seconds = len(x)/RATE
    across = lambda s: 40+1360*s/seconds
    for hertz in (60, 125, 250, 500, 1000, 2000, 4000, 8000):
        k = 69+12*np.log2(hertz/440)
        pen.text((2, tall*(1-(k-keys[0])/(keys[-1]-keys[0]))-6), str(hertz), fill='white')
    melody = next(iter(stems))  # The tune's part comes first in every song.
    for part, start, hold, k, *_ in log:
        if part == melody and k:
            y = tall*(1-(k-keys[0])/(keys[-1]-keys[0]))
            pen.line([(across(start), y), (across(start+hold), y)], fill=(90, 255, 170))
    for i, s in enumerate(bars[::4]):
        if 0 <= s < seconds:
            pen.line([(across(s), 0), (across(s), 700)], fill=(70, 90, 120))
            pen.text((across(s)+2, tall+4), str(i*4+1), fill='white')
    points = [(across((i+.5)*.5), 700-np.clip(v+45, 0, 40)*5.5) for i, v in enumerate(curve)]
    pen.line(points, fill=(255, 170, 60), width=2)
    for v in (-40, -30, -20, -10):
        pen.text((2, 700-(v+45)*5.5-6), str(v), fill='white')
    pen.text((44, 715), f'{name}: spectrogram with written {melody} in green, momentary loudness in LUFS below, bar numbers between', fill='white')
    sheet.save(OUT/'check'/f'{name}.png')
    loud = [round(float(np.mean(curve[int(a*2):max(int(a*2)+1, int(b*2))])), 1) for a, b in zip(bars[::4], bars[4::4]) if 0 <= a < seconds-1]
    print('loudness per four bars', loud)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
