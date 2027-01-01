"""A sheet of music and the desk it is mixed on.

A sketch writes its notes on a Sheet. Every part is played alone, set to its own loudness (measured, because nobody
here can hear), and mixed. Bars count from 1, steps are sixteenths from 0 to 15, a beat is a whole number of pictures.
Notes read step:pitch[+pitch]:length in steps:strength[:f]. f is a brass fall. Drum rows hold one digit a step.
"""
import json
import subprocess
import zlib
from pathlib import Path

from players import PLAYERS, RATE, band, np, studio
import mix
from scipy import signal
from scipy.io import wavfile

ROOT = band.ROOT
OUT = ROOT/'.local/keskiyo'
CEILING = 10**(-2.3/20)
KEYS = studio.pitch
K1 = [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585]
K2 = [1, -2, 1], [1, -1.99004745483398, .99007225036621]


def blocks(x, size=.4, hop=.1):
    """K-weighted loudness in overlapping blocks."""
    y = signal.lfilter(*K2, signal.lfilter(*K1, x, axis=0), axis=0)
    total = np.concatenate([[0], np.cumsum((y**2).sum(1))])
    starts = np.arange(0, max(1, len(x)-int(size*RATE)), int(hop*RATE))
    return -.691+10*np.log10((total[np.minimum(starts+int(size*RATE), len(x))]-total[starts])/(size*RATE)+1e-12)


class Sheet:
    def __init__(self, name, title, pictures, bars, sections, swing=0.):
        self.name, self.title, self.pictures, self.bars, self.sections, self.swing = name, title, pictures, bars, sections, swing
        self.step = RATE*pictures//60//4
        self.bar = self.step*16
        self.length = self.bar*bars
        self.parts, self.events, self.rides, self.silences, self.tails = {}, [], [(1, 0), (bars+1, 0)], [], {}
        self.space, self.accents = None, []
        self.pump_from = 'kick'

    def place(self, bar, step=0.):
        pair, within = divmod(float(step), 2)
        lag = self.swing*(within if within < 1 else 2-within)
        return round((bar-1)*self.bar+(pair*2+within+lag)*self.step)

    def part(self, name, player, level, pan=0., hall=.1, low=95, pump=0., loose=3., late=0., group='harmony', squeeze=2.,
             bellows=False):
        """level is the loudness of its loud passages, late a constant lean in milliseconds."""
        self.parts[name] = dict(player=player, level=level, pan=pan, hall=hall, low=low, pump=pump, loose=loose, late=late,
                                group=group, squeeze=squeeze, bellows=bellows)

    def note(self, part, bar, step, keys, length, touch, mark='', gain=1.):
        rng = np.random.default_rng(zlib.crc32(f'{self.name} {part} {bar} {step} {keys}'.encode()))
        p = self.parts[part]
        swaying = np.sin(2*np.pi*(bar+float(step)/16)/3.7)+np.sin(2*np.pi*(bar+float(step)/16)/1.9+len(part))
        lean = .35*p['loose']*swaying+np.clip(rng.normal(0, p['loose']), -2*p['loose'], 2*p['loose'])
        # The first note after a silence is together.
        at = self.place(bar, step)
        if at not in [end for _, end in self.silences]:
            at += round((lean+p['late'])*RATE/1000)
        self.events.append(dict(part=part, at=max(0, at), bar=bar, step=float(step), keys=list(keys), hold=length*self.step/RATE,
                                v=touch/100*gain*rng.uniform(.95, 1.04), mark=mark, seed=int(rng.integers(2**31))))

    def phrase(self, part, bar, text, up=0, gain=1.):
        """Several notes on one breath. An s slides slowly into its note."""
        rng = np.random.default_rng(zlib.crc32(f'{self.name} {part} {bar} {text}'.encode()))
        keys, notes, lean = [], [], 0.
        first = None
        for token in text.split():
            step, name, length, touch, *slide = token.split(':')
            lean = .6*lean+rng.normal(0, self.parts[part]['loose'])/1000  # A player who is late stays late for a while.
            at = self.place(bar, step)/RATE+float(np.clip(lean, -.03, .03))
            first = at if first is None else first
            keys.append(KEYS(name)+up)
            notes.append([round(at-first, 4), round(float(length)*self.step/RATE, 4), round(int(touch)/100*gain*rng.uniform(.95, 1.04), 3), .2 if slide else 0])
        for now, after in zip(notes, notes[1:]):
            if now[0]+now[1] > after[0]-.02:
                now[1] = round(after[0]-now[0], 4)
        self.events.append(dict(part=part, at=max(0, round(first*RATE)), bar=bar, step=float(text.split(':')[0]), keys=keys, hold=notes[-1][0]+notes[-1][1],
                                v=max(n[2] for n in notes), mark=notes, seed=int(rng.integers(2**31))))

    def line(self, parts, bar, text, up=0, gain=1.):
        """One line for one part or several, each at its own octave: 'violins horn-12'."""
        for part in parts.split():
            part, _, down = part.partition('-')
            before, last = None, 0
            for token in text.split():
                step, names, length, touch, *mark = token.split(':')
                keys = [KEYS(n)+up-int(down or 0) for n in names.split('+')]
                mark = mark[0] if mark else before if self.parts[part]['player'] in ('lead', 'whistler') else ''
                touch, length = int(touch), float(length)
                # Nobody plays the same loud note twice in the same way.
                if keys[0] == before and touch > 75 and abs(touch-last) < 7:
                    touch, length = last-9, .86*length
                self.note(part, bar, step, keys, length, touch, mark, gain)
                before, last = keys[0], touch

    def row(self, part, bar, digits, keys=(), length=1, gain=1.):
        assert len(digits) == 16, (part, bar, len(digits))
        for step, mark in enumerate(digits):
            if mark != '.':
                self.note(part, bar, step, keys, length, 100*int(mark)/9, '', gain)

    def kit(self, bar, gain=1., **rows):
        for part, digits in rows.items():
            self.row(part, bar, digits, gain=gain)

    def fx(self, part, bar, step, length, db=0.):
        self.note(part, bar, step, [], length, 100*10**(db/20))

    def silence(self, bar, first, last=16, tail=.005):
        """Nothing at all from one step to another, once the room has rung for tail seconds."""
        self.silences.append((self.place(bar, first), (bar-1)*self.bar+round(last*self.step)))
        self.tails[self.silences[-1][0]] = tail

    def curve(self, points):
        bars, values = zip(*points)
        marks = np.arange(0, self.length+480, 480)
        y = np.interp(marks/self.bar+1, np.array(bars)+np.arange(len(bars))*1e-6, values)
        return np.interp(np.arange(self.length), marks, y)


def play(sheet, name):
    """The notes of one part, kept on disk until a note or a player changes."""
    p = sheet.parts[name]
    events = [e for e in sheet.events if e['part'] == name]
    stamp = zlib.crc32(json.dumps([events, p['player'], p['pan'], sheet.length]).encode()+Path(__file__).with_name('players.py').read_bytes())
    file = OUT/sheet.name/f'{name}-{stamp:08x}.npy'
    if file.exists():
        return file, None
    x = np.zeros((sheet.length, 2))
    for e in events:
        y = PLAYERS[p['player']](np.random.default_rng(e['seed']), e['keys'], e['hold'], e['v'], e['mark'])[:sheet.length-e['at']]
        y = (y[:, None] if y.ndim == 1 else y)*np.sqrt([1-p['pan'], 1+p['pan']])
        n = min(len(y), 96)
        y[:16] *= np.linspace(0, 1, 16)[:len(y), None]
        y[-n:] *= np.linspace(1, 0, n)[:, None]
        x[e['at']:e['at']+len(y)] += y
    for old in file.parent.glob(f'{name}-????????.npy'):
        old.unlink()
    np.save(file, x.astype('f4'))
    return file, x


def perform(job):
    """Play one part, put it at its level and leave it as a file."""
    sheet, name = job
    p = sheet.parts[name]
    file, x = play(sheet, name)
    ready, key = OUT/sheet.name/f'{name}.npy', OUT/sheet.name/f'{name}.txt'
    setting = f'{file.name} {sorted(p.items())}'
    if ready.exists() and key.exists() and key.read_text() == setting:
        return name
    x = np.load(file).astype(float) if x is None else x
    if p['bellows']:  # One pair of arms for every reed: the pressure wanders, and the bellows turn each second bar.
        rng = np.random.default_rng(zlib.crc32(name.encode()))
        marks = np.arange(0, sheet.length+RATE, RATE//3)
        air = np.interp(np.arange(sheet.length), marks, 1+rng.normal(0, .07, len(marks)))
        t = np.arange(-4800, 4801)/RATE
        for turn in range(2*sheet.bar, sheet.length-4801, 2*sheet.bar):
            air[turn-6000:turn+3601] *= 1-.45*np.exp(-(t/.02)**2)
        x *= air[:, None]
    x = signal.sosfilt(signal.butter(2, p['low'], 'highpass', fs=RATE, output='sos'), x, axis=0)
    if p['squeeze'] > 1:
        x = mix.compress(x, .5*np.abs(x).max(), p['squeeze'])
    loud = blocks(x)
    top = np.percentile(loud[loud > loud.max()-20], 85)
    x *= 10**((p['level']-top)/20)
    np.save(ready, x.astype('f4'))
    key.write_text(setting)
    return name


def duck(sheet):
    out = np.zeros(sheet.length)
    t = np.arange(round(.22*RATE))/RATE
    shape = np.minimum(1, t/.003)*np.exp(-np.maximum(0, t-.02)/.055)
    for e in sheet.events:
        if e['part'] == sheet.pump_from:
            n = min(len(shape), sheet.length-e['at'])
            out[e['at']:e['at']+n] = np.maximum(out[e['at']:e['at']+n], e['v']*shape[:n])
    return out


def master(sheet):
    """Sum the parts with one hall, ride the sections, cut the silences and limit."""
    folder = OUT/sheet.name
    kicks = duck(sheet)
    groups, send = {}, np.zeros((sheet.length, 2))
    for name, p in sheet.parts.items():
        x = np.load(folder/f'{name}.npy').astype(float)
        if p['pump']:
            x *= (1-p['pump']*kicks)[:, None]
        send += x*p['hall']
        groups[p['group']] = groups.get(p['group'], 0)+x
    send = signal.sosfilt(signal.butter(2, 230, 'highpass', fs=RATE, output='sos'), send, axis=0)
    rng = np.random.default_rng(12)
    hall = np.stack([signal.oaconvolve(send[:, c]*.75+send[:, 1-c]*.25, studio.room(rng, c, 2.3))[:sheet.length] for c in range(2)], 1)
    middle = hall.mean(1)[:, None]
    groups['hall'] = 2*(middle+.6*(hall-middle))
    for name in ('harmony', 'hall'):  # Room for the tune and the snare in the low middle.
        groups[name] -= .35*signal.sosfiltfilt(signal.butter(1, [210, 430], 'bandpass', fs=RATE, output='sos'), groups[name], axis=0)
    if sheet.space:  # A bigger hall for the parts that ask for one.
        send *= (10**(sheet.curve(sheet.space)/20)*(sheet.curve(sheet.space) > -50))[:, None]
        big = np.stack([signal.oaconvolve(send.mean(1), studio.room(rng, c, 4.6))[:sheet.length] for c in range(2)], 1)
        groups['hall'] += 2*(.6*big+.4*big.mean(1)[:, None])
    dry, wet = np.ones(sheet.length), np.ones(sheet.length)
    for start, end in sheet.silences:
        dry[start-960:start] = np.linspace(1, 0, 960)
        dry[start:end] = wet[start:end] = 0
        n = round(sheet.tails[start]*RATE)
        if sheet.tails[start] > .02:
            wet[start:start+n] = np.cos(np.linspace(0, np.pi/2, n))**2
        else:
            wet[start-960:start] = np.linspace(1, 0, 960)
    fade = int(.35*RATE)
    ride = 10**(sheet.curve(sheet.rides)/20)
    ride[-fade:] *= np.cos(np.linspace(0, np.pi/2, fade))**2
    groups = {name: x*(ride*(wet if name == 'hall' else dry))[:, None] for name, x in groups.items()}
    total = sum(groups.values())
    peaks = mix.true_peaks(total)
    mix.LENGTH, mix.CEILING = sheet.length, CEILING
    drive = 1.
    for _ in range(4):
        gain = mix.limiter(peaks, drive)
        wavfile.write(folder/'trial.wav', RATE, (total*gain[:, None]).astype('f4'))
        loud = mix.measure(folder/'trial.wav')[0]
        if abs(loud+14) < .06:
            break
        drive *= 10**((-14-loud)/20)
    (folder/'trial.wav').replace(folder/'mix.wav')
    np.savez(folder/'groups.npz', **{name: (x*gain[:, None]).astype('f4') for name, x in groups.items()})
    (folder/'events.json').write_text(json.dumps(sheet.events))
    song = OUT/f'{sheet.name}.m4a'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', folder/'mix.wav', '-c:a', 'aac', '-b:a', '192k', '-metadata', f'title={sheet.title}',
                    '-metadata', 'album=RATIKKA', '-movflags', '+faststart', song], check=True)
    cut = 20*np.log10(gain/drive)
    return dict(name=sheet.name, seconds=round(sheet.length/RATE, 2), drive=round(float(20*np.log10(drive)), 1),
                limited_max=round(float(cut.min()), 1), limited_share=round(float((cut < -1).mean()), 3),
                aac=mix.measure(song))
