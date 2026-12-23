"""Measure the rendered score. Run after mix.py: .venv/bin/python media/film/virroitin/check.py [reference.mp4 ...]

Asserts length, loudness, peaks, the beat grid, stem sums, mono folding and stray clicks. Prints each section's
level and spectrum beside the reference films, and draws spectrograms into .local/trailer-score/check.
This is evidence about the signal. Someone still has to listen.
"""
import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import band
import score
from mix import BAR, LENGTH, OUT, RATE, STEMS, measure, np, signal
from PIL import Image, ImageDraw

SECTIONS = {'intro': (1, 6), 'tour': (7, 24), 'build': (25, 30), 'dive': (31, 36), 'curling': (37, 38), 'return': (39, 39),
            'lamps': (40, 47), 'lift': (48, 49), 'finale': (50, 57), 'launch': (58, 58), 'landing': (59, 61), 'logo': (62, 63)}
BANDS = [(20, 60), (60, 120), (120, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000), (8000, 16000)]


def read(path):
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', path, '-vn', '-ar', str(RATE), '-ac', '2', '-f', 'f32le', '-'])
    return np.frombuffer(raw, '<f4').reshape(-1, 2).astype(float)


def loudness(x):
    """Ungated BS.1770 level at 48 kHz."""
    y = signal.lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], x, axis=0)
    y = signal.lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], y, axis=0)
    return -.691+10*np.log10(np.mean(y**2, 0).sum()+1e-12)


def spectrum(x):
    """Power in each band relative to the whole, in dB."""
    f, p = signal.welch(x, RATE, nperseg=16384, axis=0)
    p = p.sum(1)
    return np.array([10*np.log10(p[(f >= a) & (f < b)].sum()/p.sum()+1e-12) for a, b in BANDS])


def cut(x, first, last):
    return x[(first-1)*BAR:last*BAR]


def grid(drums):
    """Correlate a fresh kick with every kick printed on a beat, against 22,400 samples a beat."""
    template = signal.sosfiltfilt(signal.butter(2, [30, 900], 'bandpass', fs=RATE, output='sos'), band.kick(np.random.default_rng(1), 1.)[:4800])
    x = signal.sosfiltfilt(signal.butter(2, [30, 900], 'bandpass', fs=RATE, output='sos'), drums.mean(1))
    lags = []
    for bar, rows in score.RIG.items():
        for step in range(0, 16, 4):
            if rows.get('k', '.'*16)[step] == '.':
                continue
            for at in score.played(((bar-1)*4+step//4)*28*800):
                window = x[max(0, at-480):at+4800+480]
                pad = max(0, 480-at)
                lags.append((int(np.argmax(signal.correlate(window, template, 'valid')))-480+pad, bar, step))
    return lags


def clicks(x):
    """Isolated jumps far above everything else in the surrounding 30 ms. A plucked bass has one sharp edge a cycle."""
    d = np.abs(np.diff(x, n=2, axis=0)).max(1)
    d = d[:len(d)//24*24].reshape(-1, 24).max(1)
    around = np.maximum.reduce([np.roll(d, k) for k in range(-60, 61) if abs(k) > 1])
    return np.flatnonzero((d > .02) & (d > 4*around))*24/RATE


def draw(name, x):
    """Log-frequency spectrogram, 30 Hz to 16 kHz, with bar and section marks."""
    f, t, s = signal.stft(x.mean(1), RATE, nperseg=4096, noverlap=4096-BAR//32, boundary=None)
    rows = np.geomspace(16000, 30, 420)
    level = 20*np.log10(np.abs(s)+1e-7)
    picture = np.stack([np.interp(rows, f, column) for column in level.T], 1)
    v = np.clip((picture+88)/68, 0, 1)
    colour = np.stack([v**.8*255, np.clip(v*1.5-.35, 0, 1)*235, np.clip(.35*np.sin(v*np.pi)+np.clip(v*3-2, 0, 1), 0, 1)*255], 2)
    image = Image.fromarray(colour.astype('u1')).convert('RGB')
    pen = ImageDraw.Draw(image)
    wide = image.width/(len(x)/BAR)
    for section, (first, _) in SECTIONS.items():
        pen.line([((first-1)*wide, 0), ((first-1)*wide, 420)], fill=(120, 220, 255))
        pen.text(((first-1)*wide+4, 4), f'{first} {section}', fill='white')
    for hertz in (60, 250, 1000, 4000):
        pen.text((2, np.argmin(abs(rows-hertz))-6), str(hertz), fill='white')
    image.save(OUT/'check'/f'{name}.png')


def main(references):
    (OUT/'check').mkdir(exist_ok=True)
    mix = read(OUT/'virroitin-mix.wav')
    stems = {name: read(OUT/f'virroitin-{name}.wav') for name in STEMS}
    report = {}
    assert len(mix) == LENGTH == 7056*800 and all(len(x) == LENGTH for x in stems.values())
    error = np.abs(sum(stems.values())-mix).max()
    report['stem sum error, dB'] = round(20*np.log10(error+1e-12), 1)
    assert error < 2e-6*len(stems)
    for file in ('virroitin-mix.wav', 'virroitin-preview.m4a'):
        report[file] = level = dict(zip(('LUFS', 'LRA', 'dBTP'), measure(OUT/file)))
        assert abs(level['LUFS']+14) < .3 and level['dBTP'] < -1, level
    lags = grid(stems['drums'])
    report['beat kicks'] = dict(count=len(lags), worst_samples=max(abs(lag) for lag, *_ in lags))
    print('kicks off the grid', [x for x in lags if abs(x[0]) > 48])
    assert max(abs(lag) for lag, *_ in lags) <= 48  # One millisecond.
    print('\nSection     LUFS  crest  corr  mono dB | ' + ' '.join(f'{a:>5}' for a, _ in BANDS)+' | stems LUFS '+' '.join(f'{n[:7]:>7}' for n in STEMS))
    for name, (first, last) in SECTIONS.items():
        x = cut(mix, first, last)
        corr = np.corrcoef(x.T)[0, 1]
        fold = 10*np.log10(np.mean(x.mean(1)**2)/np.mean(x**2))
        crest = 20*np.log10(np.abs(x).max()/np.sqrt(np.mean(x**2)))
        level = loudness(x)
        report[name] = dict(lufs=round(level, 1), crest=round(crest, 1), correlation=round(corr, 2), mono=round(fold, 1),
                            bands=spectrum(x).round(1).tolist())
        print(f'{name:10}{level:6.1f}{crest:7.1f}{corr:6.2f}{fold:8.1f}  | '+' '.join(f'{b:5.1f}' for b in spectrum(x))+
              ' |            '+' '.join(f'{loudness(cut(y, first, last)):7.1f}' for y in stems.values()))
        assert corr > .3 and fold > -2, name
    # Can the tune be heard over the rhythm section where phones and laptops play?
    middle = {name: signal.sosfiltfilt(signal.butter(2, [350, 4000], 'bandpass', fs=RATE, output='sos'), x, axis=0) for name, x in stems.items()}
    front, back = middle['harmony']+middle['lead']+middle['effects'], middle['drums']+middle['bass']
    report['tune over rhythm, 350-4000 Hz, dB'] = clear = {
        name: round(float(loudness(cut(front, *span))-loudness(cut(back, *span))), 1) for name, span in SECTIONS.items()}
    print('tune over rhythm', clear)
    music = (mix-stems['effects']).mean(1).reshape(score.BARS, BAR)
    unit = music/np.linalg.norm(music, axis=1)[:, None]
    alike = np.abs(unit@unit.T-np.eye(score.BARS))
    report['most alike bars'] = [int(alike.argmax())//score.BARS+1, int(alike.argmax()) % score.BARS+1, round(float(alike.max()), 2)]
    print('most alike bars', report['most alike bars'])
    bars = [round(loudness(cut(mix, bar, bar)), 1) for bar in range(1, score.BARS+1)]
    report['bars'] = bars
    print('LUFS by bar', *(f'{i+1}:{v}' for i, v in enumerate(bars)))
    for path in map(Path, references):
        x = read(path)
        print(f'{path.stem[:26]:26} {loudness(x):6.1f}         | '+' '.join(f'{b:5.1f}' for b in spectrum(x)))
    for name, x in dict(stems, mix=mix).items():
        found = clicks(x)
        print('possible clicks', name, len(found), found[:12].round(3))
        report.setdefault('clicks', {})[name] = len(found)
        draw(name, x)
    print('samples at full scale', int((np.abs(mix) > .999).sum()))
    (OUT/'check'/'report.json').write_text(json.dumps(report, indent=2)+'\n')
    print(json.dumps({k: v for k, v in report.items() if k not in SECTIONS}))


if __name__ == '__main__':
    main(sys.argv[1:])
