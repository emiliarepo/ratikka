"""Timeline, performers' habits, room, mix and mastering for the auditions."""
import os
import subprocess
import sys
from pathlib import Path

import players
from players import LEAD, RATE, ROOT, filt, np, signal, studio

sys.path.insert(0, str(ROOT/'media/film/virroitin'))
from scipy.io import wavfile
from scipy.ndimage import gaussian_filter1d, minimum_filter1d

OUT = ROOT/'.local'/'auditions'
KEY = studio.pitch
SONGS = dict(tango='1-tango', night='2-night', city='3-city', metro='4-metro', snow='5-kantele', escalator='6-escalator', standing='7-standing', empty='8-empty', solo='1b-tango-solo', shade='3b-city-calm')


NAMES = 'C C# D D# E F F# G G# A A# B'.split()


def beside(name, step):
    """A neighbouring note in semitones, kept on the double bass."""
    k = KEY(name)+step
    k += 12 if k < 28 else 0
    return NAMES[k % 12]+str(k//12-1)


def tokens(text, beats):
    """'A4:1.5> D5:.5 r:1 | ...' to (start beat, keys, beats, marks). Every bar must add up."""
    at, bar = 0., 0
    for word in text.replace('|', ' | ').split():
        if word == '|':
            assert abs(at-(bar+1)*beats) < 1e-6, f'bar {bar+1} of "{text[:60]}" ends at beat {at-bar*beats}'
            bar += 1
            continue
        names, _, rest = word.partition(':')
        marks = ''.join(c for c in rest if c in ">'~^")
        length = float(rest.strip(">'~^") or 1)
        yield at, [] if names == 'r' else [KEY(n) for n in names.split('+')], length, marks
        at += length
    assert abs(at-(bar+1)*beats) < 1e-6, f'last bar of "{text[:60]}" ends at beat {at-bar*beats}'


class Song:
    remix = False  # True keeps the notes already played and only reads the mix settings.

    def __init__(self, seed, bpm, beats, bars, tempo=(), swing=0., unit=.5, drift=.006, window=None):
        self.silent = Song.remix
        self.rng = np.random.default_rng(seed)
        self.beats, self.bars, self.swing, self.unit = beats, bars, swing, unit
        # Tempo: written changes plus the slow wander of people who listen to each other.
        grid = np.arange(0, (bars+4)*beats+1)
        points = list(tempo) or [(1, 1), (bars, 1)]
        shape = np.interp(grid/beats+1, *zip(*points))
        wander = gaussian_filter1d(self.rng.standard_normal(len(grid)), 5)
        shape = shape*(1+drift*wander/wander.std())
        self.clock = np.concatenate([[0], np.cumsum(60/bpm/shape[:-1])])+.35
        self.grid = grid
        self.window = window or (1, bars+1)
        self.origin = self.seconds((self.window[0]-1)*beats)-.35
        self.length = round((self.seconds((self.window[1]-1)*beats)-self.origin+6)*RATE)
        self.parts = {}
        self.log = []

    def seconds(self, beat):
        return float(np.interp(beat, self.grid, self.clock))

    def swung(self, beat):
        """Delay the second half of each unit pair."""
        pair, within = divmod(beat, 2*self.unit)
        within /= self.unit
        lag = self.swing*(within if within < 1 else 2-within)
        return (pair*2+within+lag)*self.unit

    def part(self, name, **mix):
        self.parts[name] = Part(self, name, mix)
        return self.parts[name]


class Part:
    """One player. Timing errors are correlated, as a person's are, and loudness follows the line."""

    def __init__(self, song, name, mix):
        self.song, self.name, self.mix = song, name, mix
        self.rng = np.random.default_rng([sum(map(ord, name)), song.bars])
        self.dry = np.zeros((song.length, 2), np.float32)
        self.error = 0.
        self.lean = mix.pop('lean', 0.)      # Seconds behind the beat.
        self.loose = mix.pop('loose', .006)  # Standard deviation of timing in seconds.

    def inside(self, beat):
        a, b = self.song.window
        return (a-1)*self.song.beats-1e-6 <= beat < (b-1)*self.song.beats-1e-6

    def moment(self, beat, straight=False):
        self.error = .72*self.error+self.rng.normal(0, self.loose*.69)
        return self.song.seconds(beat if straight else self.song.swung(beat))+self.lean+float(np.clip(self.error, -.03, .03))

    def put(self, at, y, gain=1.):
        if self.song.silent:
            return
        i = round((at-LEAD-self.song.origin)*RATE)
        if i < 0:
            y, i = y[-i:], 0
        y = y[:len(self.dry)-i]
        self.dry[i:i+len(y)] += (y*gain).astype(np.float32)

    def line(self, bar, text, player, loud=(.6, .75, .6), touch=.94, legato=False, accent=.05, pan=0., octave=0, up=0, breath=True, spread=0., whole=False):
        """Play written music from a bar. loud is the arc of the whole line, and each phrase breathes inside it.

        Chords are played finger by finger unless whole is set, which hands the player all keys at once.
        """
        beats = self.song.beats
        notes = list(tokens(text, beats))
        total = notes[-1][0]+notes[-1][2]
        sounding = [n for n in notes if n[1]]
        tops = [max(n[1]) for n in sounding]
        middle, width = np.mean(tops), max(3, np.ptp(tops)/2)
        before = None
        for index, (at, keys, length, marks) in enumerate(notes):
            if not keys:
                before = None
                continue
            beat = (bar-1)*beats+at
            tied = index+1 < len(notes) and bool(notes[index+1][1])
            v = np.interp(at/total, np.linspace(0, 1, len(loud)), loud)
            v *= 1+accent*(1. if at % beats == 0 else .5 if at % 1 == 0 else -.6)+.1*(max(keys)-middle)/width
            v *= (1.16 if '>' in marks else 1)*self.rng.normal(1, .035)
            if not tied and breath:
                v *= .94
            if self.inside(beat):
                start = self.moment(beat)
                stop = self.song.seconds(self.song.swung(beat+length))+self.lean
                full = stop-start
                hold = full*(.38 if "'" in marks else 1.02 if legato and tied else touch)
                if '^' in marks:
                    hold = full+.12
                shift = [k+12*octave+up for k in keys]
                for n, item in enumerate([shift] if whole else shift):
                    if self.song.silent:
                        break
                    extra = {'origin': before} if legato and before is not None else {}
                    y = player(self.rng, item, max(.05, hold-n*spread), float(np.clip(v, .05, 1.1)), **extra)
                    if pan:
                        y = y*np.sqrt([1-pan, 1+pan])
                    # Fingers of one hand land within a few milliseconds of each other.
                    late = n*spread*self.rng.uniform(.7, 1.3)+(abs(self.rng.normal(0, .0025)) if n else 0)
                    self.put(start+late, y)
                self.song.log += [(self.name, start-self.song.origin, hold, k, beat, start-self.song.seconds(self.song.swung(beat))) for k in shift]
            before = max(keys)+12*octave+up if tied else None

    def rows(self, bar, text, strokes, gain=1.):
        """Drum rows: 'name: x..5' with one digit a step, any number of steps to the bar."""
        for row in text.strip().splitlines():
            name, _, marks = row.partition(':')
            marks = marks.replace(' ', '')
            step = self.song.beats/len(marks)
            for i, mark in enumerate(marks):
                if mark == '.':
                    continue
                beat = (bar-1)*self.song.beats+i*step
                if not self.inside(beat):
                    continue
                v = float(np.clip(int(mark)/9*self.rng.normal(1, .06), .05, 1))
                at = self.moment(beat)
                self.put(at, np.zeros((1, 2)) if self.song.silent else strokes[name.strip()](self.rng, v), gain)
                self.song.log.append((self.name+':'+name.strip(), at-self.song.origin, 0, 0, beat, at-self.song.seconds(self.song.swung(beat))))


def room(seed, decay, size=1., dark=5200):
    """Stereo impulse response: scattered early reflections from both sides, then a diffuse tail darkening with time."""
    rng = np.random.default_rng(seed)
    t = np.arange(round(decay*1.25*RATE))/RATE
    out = np.zeros((len(t), 2))
    for c in range(2):
        tail = sum(filt(rng.standard_normal(len(t)), cut, order=2)*g*np.exp(-t*6.9/(decay*life))
                   for cut, g, life in ((600, 1., 1.05), (2400, .8, .8), (dark, .55, .45)))
        tail *= np.clip((t-.012*size)/(.05*size), 0, 1)
        tail /= np.linalg.norm(tail)
        early = np.zeros(len(t))
        for ms in rng.uniform(7, 75, 18)*size:
            early[round(ms*RATE/1000)] += rng.choice([-1, 1])*np.exp(-ms/38/size)*rng.uniform(.4, 1)
        early = filt(early, 5200, order=1)
        out[:, c] = filt(tail+.5*early/np.linalg.norm(early), 160, 'highpass')
    return out/np.linalg.norm(out, axis=0)


def compress(x, threshold, ratio, attack=.012, release=.16):
    """Linked, soft and slow enough to leave the attack alone."""
    level = np.sqrt(np.mean(x[:len(x)//48*48].reshape(-1, 48, 2)**2, axis=(1, 2)))
    up, down = (np.exp(-48/RATE/s) for s in (attack, release))
    state, out = 0., np.empty(len(level))
    for i, value in enumerate(level.tolist()):
        k = up if value > state else down
        state = k*state+(1-k)*value
        out[i] = state
    gain = np.minimum(1, (np.maximum(out, 1e-6)/threshold)**(1/ratio-1))
    return x*np.interp(np.arange(len(x)), np.arange(len(gain))*48, gain)[:, None]


def bell(x, freq, db, width=1.):
    """Peaking filter, width in octaves."""
    a, w = 10**(db/40), 2*np.pi*freq/RATE
    q = np.sin(w)*np.sinh(np.log(2)/2*width*w/np.sin(w))
    b0, b1, b2 = 1+q*a, -2*np.cos(w), 1-q*a
    a0, a1, a2 = 1+q/a, -2*np.cos(w), 1-q/a
    return signal.lfilter([b0/a0, b1/a0, b2/a0], [1, a1/a0, a2/a0], x, axis=0)


def tape(x, drive=1.):
    """Even and odd warmth with the hiss-free part of a machine's treble loss."""
    y = np.tanh(drive*(x+.03))-np.tanh(drive*.03)
    return filt(y/drive, 14500, order=1)


def fader(song, points):
    """Gain over time from (bar, dB) points."""
    marks = [song.seconds((bar-1)*song.beats)-song.origin for bar, _ in points]
    return 10**(np.interp(np.arange(song.length)/RATE, marks, [db for _, db in points])/20)[:, None]


def mix(song, hall, wetness=1., ride=(), tone=(), ducks=(), drive=1.6):
    """Balance the parts. Each part may set db, pan, wet, hp, lp, bells=[(f, dB, octaves)] and press.

    ride moves the whole band by section, after the compressor, and tone holds the last equaliser bells.
    """
    send = np.zeros((song.length, 2))
    out = np.zeros((song.length, 2))
    stems = {}
    for name, part in song.parts.items():
        m, x = part.mix, part.dry.astype(float)
        if not np.any(x):
            continue
        x = filt(x, m.get('hp', 45), 'highpass')
        if 'lp' in m:
            x = filt(x, m['lp'], order=1)
        for f, db, width in m.get('bells', ()):
            x = bell(x, f, db, width)
        if m.get('press'):
            x = compress(x, np.sqrt(np.mean(x[np.abs(x).max(1) > .01]**2)+1e-9)*1.1, m['press'])
        x *= 10**(m.get('db', 0)/20)
        if m.get('pan'):
            x *= np.sqrt([1-m['pan'], 1+m['pan']])
        if 'width' in m:
            centre = x.mean(1, keepdims=True)
            x = centre+(x-centre)*m['width']
        if m.get('duck') and ducks:
            t = np.arange(round(.32*RATE))/RATE
            dip = np.minimum(1, t/.006)*np.exp(-np.maximum(0, t-.03)/.09)
            low = np.zeros(song.length)
            for at in ducks:
                i = round((at-song.origin)*RATE)
                if 0 <= i < song.length:
                    n = min(len(dip), song.length-i)
                    low[i:i+n] = np.maximum(low[i:i+n], dip[:n])
            x *= (1-m['duck']*low)[:, None]
        if 'ride' in m:
            x *= fader(song, m['ride'])
        stems[name] = x
        out += x
        send += x*m.get('wet', .2)
    ir = room(*hall)
    wet = np.stack([signal.oaconvolve(.75*send[:, c]+.25*send[:, 1-c], ir[:, c])[:song.length] for c in range(2)], 1)
    out += wetness*wet
    out = out/np.sqrt(np.mean(out**2))*.1
    # Bass stays in the middle so that small speakers and lifts agree about it.
    side = (out[:, 0]-out[:, 1])/2
    side -= filt(side, 130, order=2)
    centre = out.mean(1)
    out = np.stack([centre+side, centre-side], 1)
    out = compress(out, .11, 1.7, .03, .25)
    for f, db, width in tone:
        out = bell(out, f, db, width)
    if ride:
        out *= fader(song, ride)
    out = tape(out, drive)
    out = filt(out, 32, 'highpass')
    end = song.length
    fade = round(2.2*RATE)
    out[end-fade:] *= np.cos(np.linspace(0, np.pi/2, fade))[:, None]**2
    out[:240] *= np.linspace(0, 1, 240)[:, None]
    return out, stems


def limit(x, ceiling):
    """Look-ahead limiter on four-times oversampled peaks."""
    peak = np.abs(signal.resample_poly(x, 4, 1, axis=0)).max(1).reshape(-1, 4).max(1)
    need = np.minimum(1, ceiling/np.maximum(peak, 1e-9))
    size = round(.004*RATE)
    return x*gaussian_filter1d(minimum_filter1d(need, 2*size+1), size/3)[:, None]


def master(name, title, x, target=-19.):
    """Set loudness, keep the true peak down and write a 24-bit WAV and a 160 kb/s MP3."""
    OUT.mkdir(parents=True, exist_ok=True)
    raw, wav, mp3 = OUT/f'.{name}.wav', OUT/f'{name}.wav', OUT/f'{name}.mp3'
    wavfile.write(raw, RATE, (x*.5/np.abs(x).max()).astype(np.float32))
    x = x*.5/np.abs(x).max()*10**((target-studio.measure(raw)[0])/20)
    x = limit(x, 10**(-1.8/20))
    wavfile.write(raw, RATE, x.astype(np.float32))
    run = lambda *args: subprocess.run([studio.FF, '-y', '-loglevel', 'error', '-threads', '1', '-i', str(raw), '-metadata', f'title={title}', '-metadata', 'album=RATIKKA auditions', *args], check=True)
    run('-c:a', 'pcm_s24le', str(wav))
    run('-c:a', 'libmp3lame', '-b:a', '160k', str(mp3))
    os.remove(raw)
    print(name, f'{len(x)/RATE:.1f} s, LUFS, LRA, dBTP', studio.measure(mp3), flush=True)
    return x
