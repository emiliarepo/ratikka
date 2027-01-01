"""Measure one sketch: python media/film/keskiyo/check.py a|b|c [reference.wav]

Prints level, width and spectrum by section beside the reference, the density of onsets, each hit of the countdown and
every semitone between tune and bass. Draws a piano roll over a spectrogram into .local/keskiyo/NAME.png.
This is evidence about the signal. Someone still has to listen.
"""
import json
import sys
import wave

from desk import CEILING, OUT, RATE, band, blocks, mix, np, signal
from sketches import SKETCHES
from PIL import Image, ImageDraw

BANDS = [(20, 60), (60, 120), (120, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000), (8000, 16000)]
COLOURS = dict(drums=(120, 120, 120), bass=(90, 150, 255), harmony=(110, 200, 130), tune=(255, 190, 70), effects=(230, 120, 220))


def read(path):
    with wave.open(str(path)) as file:
        raw = np.frombuffer(file.readframes(file.getnframes()), 'u1').reshape(-1, 3)
        padded = np.concatenate([np.zeros((len(raw), 1), 'u1'), raw], 1)
        return padded.view('<i4').reshape(-1, 2)/2**31


def loudness(x):
    return float(blocks(x, len(x)/RATE)[0]) if len(x) else -99.


def spectrum(x):
    f, p = signal.welch(x, RATE, nperseg=16384, axis=0)
    p = p.sum(1)
    return ' '.join(f'{10*np.log10(p[(f >= a) & (f < b)].sum()/p.sum()+1e-12):5.1f}' for a, b in BANDS)


def onsets(x):
    """Peaks of rising energy over 24 bands, as times in seconds."""
    f, t, s = signal.stft(x.mean(1), RATE, nperseg=1024, noverlap=1024-256, boundary=None)
    edges = np.geomspace(50, 16000, 25)
    level = np.stack([np.log10(1e-4+np.abs(s[(f >= a) & (f < max(b, a+50))]).sum(0)) for a, b in zip(edges, edges[1:])])
    flux = np.maximum(0, level[:, 2:]-level[:, :-2]).sum(0)
    around = signal.medfilt(flux, 61)
    peaks, _ = signal.find_peaks(flux, height=around+.9, distance=8)
    return t[peaks+2]


def report(sheet, reference):
    x = mix.wavfile.read(OUT/sheet.name/'mix.wav')[1].astype(float)
    groups = np.load(OUT/sheet.name/'groups.npz')
    cut = lambda y, first, last: y[(first-1)*sheet.bar:last*sheet.bar]
    print(f'{sheet.name}: {sheet.length/RATE:.1f} s, {sheet.pictures} pictures a beat; LUFS, LRA, dBTP', mix.measure(OUT/sheet.name/'mix.wav'),
          'AAC', mix.measure(OUT/f'{sheet.name}.m4a'), 'highest sample', round(float(np.abs(x).max()), 3))
    print('section    from s  LUFS crest  corr mono on/s | '+' '.join(f'{a:>5}' for a, _ in BANDS)+' | '+' '.join(f'{n[:6]:>6}' for n in groups))
    found = onsets(x)
    levels = {}
    for name, (first, last) in sheet.sections.items():
        y = cut(x, first, last)
        start, end = (first-1)*sheet.bar/RATE, last*sheet.bar/RATE
        levels[name] = loudness(y)
        print(f'{name:9}{start:7.2f}{levels[name]:7.1f}{20*np.log10(np.abs(y).max()/np.sqrt(np.mean(y**2))):6.1f}{np.corrcoef(y.T)[0, 1]:6.2f}'
              f'{10*np.log10(np.mean(y.mean(1)**2)/np.mean(y**2)):5.1f}{((found >= start) & (found < end)).sum()/(end-start):5.1f} | {spectrum(y)} | '
              +' '.join(f'{loudness(cut(groups[n].astype(float), first, last)):6.1f}' for n in groups))
    if reference:
        y = read(reference)
        for name, (a, b) in dict(whole=(0, len(y)/RATE), loudest=(82, 92)).items():
            z = y[int(a*RATE):int(b*RATE)]
            print(f'ref {name:7}{a:5.0f}{loudness(z):7.1f}{"":17}{len(onsets(z))/(b-a):5.1f} | {spectrum(z)}')
    print('bars', ' '.join(f'{bar}:{loudness(cut(x, bar, bar)):.1f}' for bar in range(1, sheet.bars+1)))
    print('hits', ' '.join(f'{10-i}:{loudness(x[sheet.place(bar, step):sheet.place(bar, step)+sheet.step*3]):.1f}@{sheet.place(bar, step)/RATE:.2f}' for i, (bar, step) in enumerate(sheet.hits)))
    middle = {n: signal.sosfiltfilt(signal.butter(2, [350, 4000], 'bandpass', fs=RATE, output='sos'), groups[n].astype(float), axis=0) for n in groups}
    rest = sum(middle[n] for n in middle if n not in ('tune', 'hall'))
    print('tune over the rest, 350-4000 Hz:', ' '.join(f'{n} {loudness(cut(middle["tune"], *span))-loudness(cut(rest, *span)):.1f}' for n, span in sheet.sections.items()))
    for start, end in sheet.silences:
        print(f'silence {start/RATE:.2f} to {end/RATE:.2f} s, highest sample', np.abs(x[start:end]).max())
    print('hush below midnight', round(levels['midnight']-levels['hush'], 1), 'dB')
    clashes(sheet)
    alike(sheet)
    draw(sheet, x)


def clashes(sheet):
    """Semitones and major sevenths that sound together for more than a sixteenth, tune against bass and against chords."""
    groups = {name: p['group'] for name, p in sheet.parts.items()}
    notes = [(*span, e['part'], groups[e['part']], e) for e in sheet.events if groups[e['part']] != 'drums' for span in spans(e)]
    lines = set()
    for start, end, key, part, group, e in notes:
        if group != 'tune' or part == 'glock':
            continue
        for start2, end2, key2, part2, group2, e2 in notes:
            both = min(end, end2)-max(start, start2)
            if both > sheet.step/RATE*1.2 and (key-key2) % 12 in (1, 11) and (group2 == 'bass' or group2 in ('harmony', 'tune') and part < part2):
                lines.add(f"{e['bar']}.{e['step']:g} {part} {name(key)} / {part2} {name(key2)}")
    print(len(lines), 'clashes:', '; '.join(sorted(lines, key=lambda x: float(x.split()[0].replace('.', '', 1) and x.split()[0].split('.')[0]))))


def spans(e):
    """Start, end and key of every note, also of those on one breath."""
    start = e['at']/RATE
    if isinstance(e['mark'], list):
        return [(start+at, start+at+length, k) for k, (at, length, *_) in zip(e['keys'], e['mark'])]
    return [(start, start+e['hold'], k) for k in e['keys']]


def alike(sheet):
    """Loud notes that follow the same note in the same part with the same strength and length."""
    last, found = {}, []
    for e in sorted((e for e in sheet.events if e['keys'] and not isinstance(e['mark'], list)), key=lambda e: e['at']):
        before = last.get(e['part'])
        if before and before['keys'] == e['keys'] and e['v'] > .8 and abs(before['v']-e['v']) < .04 and abs(before['hold']-e['hold']) < .02 and e['at']-before['at'] < sheet.bar/2:
            found.append(f"{e['part']} {e['bar']}.{e['step']:g}")
        last[e['part']] = e
    print(len(found), 'loud notes alike:', '; '.join(found))


def name(key):
    return ('C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B')[key % 12]+str(key//12-1)


def draw(sheet, x):
    wide, high = 1800, 520
    picture = Image.new('RGB', (wide, high+400), (14, 16, 22))
    pen = ImageDraw.Draw(picture)
    at = lambda s: s*wide/(sheet.length/RATE)
    for bar in range(1, sheet.bars+1):
        pen.line([(at((bar-1)*sheet.bar/RATE), 0), (at((bar-1)*sheet.bar/RATE), high)], fill=(44, 48, 60))
    for title, (first, _) in sheet.sections.items():
        left = at((first-1)*sheet.bar/RATE)
        pen.line([(left, 0), (left, high+400)], fill=(120, 220, 255))
        pen.text((left+4, 4), title, fill='white')
    for e in sorted(sheet.events, key=lambda e: sheet.parts[e['part']]['group'] == 'tune'):
        colour = COLOURS[sheet.parts[e['part']]['group']]
        shade = tuple(int(c*(.35+.65*min(1, e['v']))) for c in colour)
        for start, end, key in spans(e):
            y = high-6-(key-24)*7
            pen.rectangle([at(start), y, max(at(start)+2, at(end)), y+5], fill=shade)
    f, t, s = signal.stft(x.mean(1), RATE, nperseg=4096, noverlap=max(0, 4096-sheet.length//wide), boundary=None)
    rows = np.geomspace(16000, 30, 400)
    level = 20*np.log10(np.abs(s)+1e-7)
    v = np.clip((np.stack([np.interp(rows, f, column) for column in level.T], 1)+88)/68, 0, 1)
    colour = np.stack([v**.8*255, np.clip(v*1.5-.35, 0, 1)*235, np.clip(.35*np.sin(v*np.pi)+np.clip(v*3-2, 0, 1), 0, 1)*255], 2)
    picture.paste(Image.fromarray(colour.astype('u1')).resize((wide, 400)), (0, high))
    picture.save(OUT/f'{sheet.name}.png')


if __name__ == '__main__':
    report(SKETCHES[sys.argv[1]].compose(), sys.argv[2] if len(sys.argv) > 2 else None)
