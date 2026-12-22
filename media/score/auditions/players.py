"""The players: recorded CC0 notes under a bow, breath or finger, and models where no free recording exists.

Everything returns stereo (n, 2) at 48 kHz, starting where the note is meant to be heard plus LEAD seconds.
"""
import json
import re
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io import wavfile

ROOT = Path(__file__).resolve().parents[3]
sys.path[:0] = [str(ROOT/'media/film/virroitin'), str(ROOT/'media/score')]
import band
import studio
from band import RATE, TAU, gate, hz, lowpass, seconds

LEAD = .03  # Seconds of a recording kept before its attack.
STORE = ROOT/'.local'/'samples'
FILES = json.loads(Path(__file__).with_name('samples.json').read_text())['files']


FRAME, TABLE = 256, 2048


def additive(rng, freq, weight, harmonics=60):
    """The band's harmonic sum, drawn as one cycle every 5 ms and read back between frames.

    The cost no longer grows with the number of harmonics, which matters on a busy machine.
    """
    n = len(freq)
    marks = np.arange(0, n+2*FRAME, FRAME)
    slow = freq[np.minimum(marks, n-1)]
    count = max(1, min(harmonics, int(15500/freq.max())))
    spectra = np.zeros((len(marks), TABLE//2+1), complex)
    for h in range(1, count+1):
        spectra[:, h] = np.asarray(weight(h, h*slow, marks/RATE))*np.exp(1j*(rng.uniform(-1.4, 1.4)-np.pi/2))*TABLE/2
    tables = np.fft.irfft(spectra, TABLE, axis=1).astype(np.float32)
    tables = np.concatenate([tables, tables[:, :1]], 1).ravel()
    turn = np.mod(np.cumsum(freq)/RATE, 1)*TABLE
    i = np.minimum(turn.astype(np.int64), TABLE-1)
    f = (turn-i).astype(np.float32)
    frame, g = np.divmod(np.arange(n), FRAME)
    g = (g/FRAME).astype(np.float32)
    at = frame*(TABLE+1)+i
    now = tables[at]*(1-f)+tables[at+1]*f
    at += TABLE+1
    return (now*(1-g)+(tables[at]*(1-f)+tables[at+1]*f)*g).astype(float)


band.slow_additive, band.additive = band.additive, additive


def filt(x, freq, kind='lowpass', order=2):
    return signal.sosfilt(signal.butter(order, freq, kind, fs=RATE, output='sos'), x, axis=0)


def stereo(y, pan=0.):
    return y[:, None]*np.sqrt([1-pan, 1+pan])


def noise(rng, n, band_):
    return studio.noise(rng, n, band_)


# Recordings

@lru_cache(None)
def load(path):
    """Read, resample to 48 kHz, cut to the attack and return (samples, level)."""
    rate, x = wavfile.read(path)
    x = x.astype(np.float32)/(np.iinfo(x.dtype).max if x.dtype.kind == 'i' else 1)
    x = x if x.ndim == 2 else np.repeat(x[:, None], 2, 1)
    x = x[:, :2]
    if rate != RATE:
        x = signal.resample_poly(x, RATE//np.gcd(RATE, rate), rate//np.gcd(RATE, rate), axis=0).astype(np.float32)
    hop = RATE//500
    env = np.sqrt(np.mean(x[:len(x)//hop*hop].reshape(-1, hop, 2)**2, axis=(1, 2)))
    start = max(0, int(np.argmax(env > .12*env.max()))*hop-round(LEAD*RATE))
    x = x[start:]
    if len(x) > 60:
        x[:48] *= np.linspace(0, 1, 48)[:, None]
    loud = np.sort(env)[-max(1, len(env)//6):]
    return x, float(np.sqrt(np.mean(loud**2)))


def tune(x, guess):
    """Fundamental of a recording as a fractional key, near guess modulo octaves."""
    y = x.mean(1)[round(.12*RATE):round(1.3*RATE)]
    y = y*np.hanning(len(y))
    size = 1 << 18
    power = np.abs(np.fft.rfft(y, size))
    best = None
    for key in (guess, guess+12, guess-12):
        grid = key+np.arange(-.7, .7, .01)
        score = 0
        for h in range(1, 7):
            score = score+np.interp(hz(grid)*h*size/RATE, np.arange(len(power)), power)/h**.3
        i = int(np.argmax(score))
        value = score[i]
        odd = np.interp(hz(grid[i])*np.array([1, 3, 5])*size/RATE, np.arange(len(power)), power).sum()
        # An octave too low has nothing on its odd harmonics.
        value *= .25+min(1, odd/(.12*score[i]))
        if best is None or value > best[0]*1.05:
            best = (value, grid[i])
    return float(best[1])


NAMED = re.compile(r'[ _]([A-G]#?)(\d)[_.]')


@lru_cache(None)
def zones(instrument):
    """[(key as heard, path)], with the library's octave naming corrected by ear, that is by spectrum."""
    out = []
    for row in FILES:
        if row['instrument'] != instrument:
            continue
        path = STORE/row['source']/row['path']
        found = NAMED.search(path.name)
        if instrument == 'piano':
            guess = 21+2*int(path.stem[-3:])
        else:
            guess = 12*(1+int(found[2]))+'C C#D D#E F F#G G#A A#B '.index(found[1].ljust(2))//2
        out.append((guess, path))
    # The whole set shares one octave offset, so let the notes vote.
    votes = []
    for guess, path in out[::max(1, len(out)//7)]:
        votes.append(round((tune(load(path)[0], guess)-guess)/12))
    shift = 12*int(np.median(votes))
    return [(guess+shift, path) for guess, path in out]


@lru_cache(None)
def heard(path, guess):
    """Correct a recording's tuning by at most 60 cents."""
    x = load(path)[0]
    y = x.mean(1)[round(.15*RATE):round(1.6*RATE)]
    size = 1 << 19
    power = np.abs(np.fft.rfft(y*np.hanning(len(y)), size))
    grid = guess+np.arange(-.6, .6, .005)
    score = sum(np.interp(hz(grid)*h*size/RATE, np.arange(len(power)), power) for h in (1, 2, 3))
    return float(grid[int(np.argmax(score))])


def sample(rng, instrument, key, hold, v, want='', bend=None, skip=0., release=.18, attack=0.):
    """Play the nearest recording. bend is semitones over time and skip drops the first attack for legato."""
    rows = [(k, p) for k, p in zones(instrument) if want in p.name]
    near = min(abs(k-key) for k, _ in rows)
    rows = [(k, p) for k, p in rows if abs(k-key) <= near+(1 if len(rows) > 14 else 0)]
    root, path = rows[rng.integers(len(rows))]
    x, level = load(path)
    root = heard(path, root)
    n = round((LEAD+hold+release*3)*RATE)
    t = np.arange(n)/RATE-LEAD
    shift = np.full(n, key-root+rng.normal(0, .025))
    if bend is not None:
        shift = shift+bend(np.maximum(t, 0))
    where = skip*RATE+np.concatenate([[0], np.cumsum(2**(shift[:-1]/12))])
    # Sustains that run out turn round inside their steady part.
    end = len(x)-2
    if where[-1] > end:
        if hold > .5*end/RATE and instrument in ('violins', 'violas', 'cellos', 'violin', 'reed'):
            a, b = .45*end, .8*end
            loop = np.mod(where-a, 2*(b-a))
            where = np.where(where < b, where, a+np.where(loop < b-a, loop, 2*(b-a)-loop))
        else:
            where = np.minimum(where, end)
    i = where.astype(int)
    f = (where-i)[:, None].astype(np.float32)
    y = x[i]*(1-f)+x[i+1]*f
    y = y/level*np.exp(-np.maximum(t-hold, 0)/release)[:, None]
    if attack:
        y = y*(np.sin(np.clip((t+LEAD)/(attack+LEAD), 0, 1)*np.pi/2)**2)[:, None]
    y[-480:] *= np.linspace(1, 0, 480)[:, None]
    # Softer playing is darker as well as quieter.
    if v < .8:
        y = filt(y, 2200+11000*v**1.5, order=1)
    return y*.2*v**1.3


def hit(rng, instrument, want, v, length=1., pitch=0.):
    """One unpitched stroke, chosen from the round robins whose names match."""
    rows = [STORE/r['source']/r['path'] for r in FILES if r['instrument'] == instrument and re.search(want, r['path'].rsplit('/', 1)[-1])]
    x, _ = load(rows[rng.integers(len(rows))])
    n = min(len(x), round((LEAD+length)*RATE))
    speed = 2**((pitch+rng.normal(0, .25))/12)
    where = np.minimum(np.arange(int(n/speed))*speed, len(x)-2)
    i = where.astype(int)
    y = x[i]*(1-(where-i)[:, None])+x[i+1]*(where-i)[:, None]
    y = y/np.abs(y).max()
    fade = min(len(y), round(.35*length*RATE))
    y[-fade:] *= np.linspace(1, 0, fade)[:, None]**2
    return y*v**1.3


# Free reeds

def pad(y):
    """Shift a model so that it lines up with the recordings."""
    y = y if y.ndim == 2 else stereo(y)
    return np.concatenate([np.zeros((round(LEAD*RATE), 2)), y])


def bellows(rng, t, hold, shape):
    """Pressure of one phrase note: shape is 'swell', 'fade', 'even' or 'stab'."""
    u = np.clip(t/max(hold, .05), 0, 1.2)
    arc = dict(swell=.62+.45*np.sin(np.pi*np.clip(u, 0, 1)**.8), fade=1.06-.34*u, even=.92+.08*np.sin(np.pi*np.clip(u, 0, 1)), stab=np.exp(-t/.16)*.8+.25)[shape]
    # The left arm is never perfectly steady.
    slow = np.interp(t, np.arange(0, t[-1]+.3, .13), rng.normal(1, .022, len(np.arange(0, t[-1]+.3, .13))))
    return arc*slow


def accordion(rng, key, hold, v, shape='swell', ranks=(0, .075), low=False, slide=0.):
    """Two or three reed banks a few cents apart, a wooden cassotto, key noise and a bellows arm.

    The reed is a pulse whose duty narrows with pressure, so loud notes are brighter as well as louder.
    """
    t = seconds(hold+.16)
    press = bellows(rng, t, hold, shape)*gate(t, .016 if shape != 'stab' else .006, hold, .028)
    slow = press[::band.CONTROL]
    late = np.clip((t-.32)/.5, 0, 1)
    wave = .055*np.sin(TAU*5.1*t+rng.random()*6)*late  # Fingers shake the bellows on long notes.
    out = np.zeros((len(t), 2))
    banks = [(d, 1., p) for d, p in zip(ranks, (-.35, .35, .1))]+([(-12+rng.normal(0, .01), .55, 0)] if low else [])
    for detune, loud, pan in banks:
        def level(h, fh, tc):
            p = np.interp(tc, np.arange(len(slow))*band.CONTROL/RATE, slow)
            duty = .31-.09*v*p
            reed = np.abs(np.sin(np.pi*h*duty))/h**.86
            body = 1+.55*np.exp(-(np.log2(fh/480)/.5)**2)+.75*np.exp(-(np.log2(fh/1150)/.42)**2)-.35*np.exp(-(np.log2(fh/2900)/.4)**2)
            return reed*body*lowpass(fh, 1500+3300*v*p, 1.6)*p
        freq = hz(key+detune+rng.normal(0, .012))*2**((wave-.12*np.exp(-t/.022)+slide*np.exp(-t/.045))/12)
        out += stereo(additive(rng, freq, level, 40)*loud, pan)
    air = noise(rng, len(t), [900, 5200])*.012*press
    click = noise(rng, len(t), [500, 3800])*.05*np.exp(-t/.006)
    out = out*.4+(air+click)[:, None]
    return pad(np.tanh(1.1*out)*v**1.1*.33)


def musette(rng, key, hold, v, shape='swell', slide=0.):
    """The melody accordion: modelled banks around two recorded free reeds that supply the real reed's edge."""
    y = accordion(rng, key, hold, v, shape, (-.01, .085), low=True, slide=slide)
    n = len(y)
    for detune, pan in ((-.05, -.3), (.06, .3)):
        real = sample(rng, 'reed', key, hold, v, 'Normal', lambda t: detune+0*t, release=.03, attack=.02)
        real = filt(real, 3600, order=2)[:n]
        y[:len(real)] += real*np.sqrt([1-pan, 1+pan])*.32
    return y


def harmonium(rng, key, hold, v):
    y = accordion(rng, key, hold, v*.8, 'even', (0, .03), low=False)
    n = len(y)
    t = np.arange(n)/RATE
    y = filt(y, 1900, order=1)*np.sin(np.clip(t/min(.5, hold/2), 0, 1)*np.pi/2)[:, None]**2
    tail = min(n, round(.22*RATE))
    y[-tail:] *= np.linspace(1, 0, tail)[:, None]
    return y


# Electric keys and guitars

def tine(rng, key, hold, v):
    """Electric piano: a struck tine near its pickup, whose nonlinearity makes the bark, and a stereo tremolo."""
    t = seconds(hold+.3)
    f = hz(key+rng.normal(0, .015))
    life = 2.9*2**(-(key-60)/21)
    env = np.exp(-t/life)*.72+.28*np.exp(-t/(life*.22))
    swing = np.sin(TAU*f*t+.02*np.sin(TAU*f*7.1*t)*np.exp(-t/.2))
    # Distance between tine and pickup: harder notes travel further through the field.
    drive = .5+1.9*v**1.5*env
    tone = (np.tanh(drive*(swing+.34))-np.tanh(drive*.34))/np.tanh(drive)
    bar = .16*v*np.sin(TAU*f*6.27*t)*np.exp(-t/.055)+.05*np.sin(TAU*f*2*t)*np.exp(-t/life*1.4)
    knock = .09*noise(rng, len(t), [180, 1600])*np.exp(-t/.007)
    y = (tone*env+bar+knock)*gate(t, .0016, hold, .055)
    y = filt(y, 3400+7000*v, order=1)
    spin = .2*np.sin(TAU*4.7*(t+rng.random()*.02))
    return pad(np.stack([y*(1+spin), y*(1-spin)], 1)*v**1.2*.34)


def crystal(rng, key, hold, v):
    """The 1980s digital electric piano: three FM pairs, one of them a glassy fourteenth harmonic."""
    t = seconds(hold+.4)
    out = np.zeros((len(t), 2))
    for detune, pan in ((-.045, -.5), (.045, .5)):
        f = hz(key+detune+rng.normal(0, .008))
        body = np.sin(TAU*f*t+(.9*v+.35)*np.exp(-t/.7)*np.sin(TAU*f*t))*np.exp(-t/2.1)
        warm = .6*np.sin(TAU*f*t+.5*np.sin(TAU*f*2*t)*np.exp(-t/.9))*np.exp(-t/2.8)
        ratio = 14 if f*15 < 14000 else 7
        glass = .26*v*np.sin(TAU*f*t+1.1*np.exp(-t/.05)*np.sin(TAU*f*ratio*t))*np.exp(-t/.35)
        out += stereo(body*.6+warm+glass, pan)
    return pad(filt(out, 7500, order=1)*gate(t, .0022, hold, .09)[:, None]*v**1.2*.17)


def fretless(rng, key, hold, v, origin=None):
    """Round electric bass with a fingertip, a growl that opens after the attack, and slides between notes."""
    t = seconds(hold+.1)
    slide = 0 if origin is None else np.clip(origin-key, -5, 5)
    f = hz(key)*2**((slide*np.exp(-t/.028)+.1*v*np.exp(-t/.02)+.09*np.sin(TAU*5*t)*np.clip((t-.35)/.4, 0, 1))/12)
    pick = rng.uniform(.17, .22)
    level = lambda h, fh, tc: (np.abs(np.sin(np.pi*h*pick))/h**.85*lowpass(fh, (430+1500*v**2)*(1+1.2*np.exp(-tc/.06)), 1.8)*np.exp(-tc*(.8+.8*h)))
    y = additive(rng, f, level, 26)+.45*np.sin(TAU*np.cumsum(f)/RATE)*np.exp(-t*.9)
    y += .06*noise(rng, len(t), [300, 2400])*np.exp(-t/.007)
    return pad(np.tanh(1.2*y)*gate(t, .003, hold, .03)*v*.5)


def clean(rng, keys, hold, v, muted=False):
    """Clean guitar through a slow chorus."""
    y = band.guitar(rng, keys, hold, v, muted)
    n = len(y)
    t = np.arange(n)/RATE
    out = y.copy()
    for c, side in ((0, 0.), (1, np.pi)):
        where = np.clip(np.arange(n)-RATE*(.009+.0022*np.sin(TAU*.7*t+side)), 0, n-1)
        out[:, c] += .6*np.interp(where, np.arange(n), y[:, c])
    return pad(filt(out, 6500, order=1)*.22)


def single(rng, key, hold, v, slide=0.):
    """One picked guitar note with finger vibrato, for melody lines."""
    t = seconds(hold+.15)
    f = hz(key)*2**((slide*np.exp(-t/.03)+.16*np.sin(TAU*5.4*t)*np.clip((t-.2)/.3, 0, 1))/12)
    level = lambda h, fh, tc: np.abs(np.sin(np.pi*h*.12))/h**.7*lowpass(fh, 1900+2600*v, 2)*np.exp(-tc*(1.1+.35*h))
    y = additive(rng, f, level, 30)+.05*noise(rng, len(t), [900, 4200])*np.exp(-t/.004)
    y = np.tanh(1.7*y)*gate(t, .0012, hold, .04)
    return pad(y*v*.36)


def lyric(rng, key, hold, v, origin=None, release=.09):
    """Lead synth: two saws and a square under a filter that follows the breath, late vibrato and a short glide."""
    t = seconds(hold+release*3)
    glide = 0 if origin is None else np.clip(origin-key, -9, 9)
    bend = glide*np.exp(-t/.026)+.17*np.sin(TAU*5.5*t+rng.random())*np.clip((t-.24)/.35, 0, 1)
    breath = gate(t, .014, hold, release)*(.82+.18*np.exp(-t/.12)+.1*np.sin(np.pi*np.clip(t/hold, 0, 1)))
    out = np.zeros((len(t), 2))
    for detune, pan in ((-.055, -.4), (.05, .4), (0, 0)):
        square = detune == 0
        def level(h, fh, tc):
            shape = (h % 2)/h if square else 1/h
            return shape*lowpass(fh, 1000+2300*v*(.55+.75*np.exp(-tc/.16)), 2, .35)
        out += stereo(additive(rng, hz(key)*2**((bend+detune)/12), level, 34), pan)
    return pad(np.tanh(.75*out)*breath[:, None]*v*.24)


def horns(rng, keys, hold, v, fall=False):
    """Synth brass section: the trailer's players with a softer top."""
    return pad(filt(band.brass(rng, keys, hold, v, fall), 3600, order=1)*.27)


def pluck(rng, key, hold, v, cut=1800., pan=0.):
    """Sequencer voice: a filtered pulse that closes quickly."""
    t = seconds(hold+.16)
    level = lambda h, fh, tc: np.abs(np.sin(np.pi*h*.27))/h*lowpass(fh, cut*(.35+1.25*v*np.exp(-tc/.075)), 3, 1.1)
    y = sum(stereo(additive(rng, np.full(len(t), hz(key+d)), level, 40), np.clip(pan+p, -.9, .9)) for d, p in ((-.04, -.25), (.04, .25)))
    return pad(np.tanh(y)*(gate(t, .002, hold, .05)*np.exp(-t/.45))[:, None]*v*.3)


def pulse_bass(rng, key, hold, v, cut=420.):
    t = seconds(hold+.08)
    level = lambda h, fh, tc: (1 if h % 2 else .5)/h*lowpass(fh, cut*(.6+1.1*np.exp(-tc/.09)), 3, .9)
    f = np.full(len(t), hz(key))
    y = additive(rng, f, level, 40)+.7*np.sin(TAU*hz(key)*t)
    return pad(np.tanh(1.2*y)*gate(t, .004, hold, .025)*v*.42)


def veil(rng, keys, hold, v, cut=1300., rise=.8):
    """Wide analogue pad, six detuned voices a chord tone, whose filter breathes."""
    t = seconds(hold+rise)
    out = np.zeros((len(t), 2))
    for key in keys:
        for voice in range(4):
            drift = .06*np.sin(TAU*rng.uniform(.1, .32)*t+rng.random()*6)+(voice-1.5)*.05
            level = lambda h, fh, tc: 1/h*lowpass(fh, cut*(.7+.4*np.sin(np.pi*np.clip(tc/hold, 0, 1))), 1.7)
            out += stereo(additive(rng, hz(key)*2**(drift/12), level, 22), (voice-1.5)*.55)
    env = np.sin(np.clip(t/rise, 0, 1)*np.pi/2)**2*np.cos(np.clip((t-hold)/rise, 0, 1)*np.pi/2)**2
    return pad(out*env[:, None]*v*.045)


# Kantele

def kantele(rng, key, hold, v, damp=False):
    """Steel strings on a hollow alder box: a recorded steel-string pluck over a modelled pair of beating strings."""
    ring = min(hold, .22) if damp else hold+2.6
    t = seconds(ring+.3)
    out = np.zeros((len(t), 2))
    f0 = hz(key+rng.normal(0, .012))
    spot = rng.uniform(.17, .24)
    for detune, pan in ((-.011, -.25), (.013, .25)):
        y = np.zeros(len(t))
        for h in range(1, min(22, int(9500/f0))+1):
            f = f0*2**(detune/12)*h*np.sqrt(1+.00016*h*h)
            loud = np.sin(np.pi*h*spot)/h**1.15*np.exp(-f/(1900+4200*v))
            box = 1+.8*np.exp(-(np.log2(f/310)/.4)**2)+.4*np.exp(-(np.log2(f/760)/.3)**2)
            life = 2.7/(1+f/1500)*2**(-(key-62)/30)
            m = min(len(t), round(8*life*RATE))  # Upper partials are gone long before the string is.
            u = t[:m]
            y[:m] += loud*box*np.sin(TAU*f*u+rng.uniform(-.4, .4))*(.75*np.exp(-u/life)+.25*np.exp(-u/life/.25))
        out += stereo(y, pan)
    out += stereo(.05*noise(rng, len(t), [700, 5200])*np.exp(-t/.004)+.09*noise(rng, len(t), [130, 420])*np.exp(-t/.025))
    env = -np.expm1(-t/.0009)*np.exp(-np.maximum(t-ring, 0)/.06)
    y = pad(out*env[:, None]*v**1.25*.36)
    real = sample(rng, 'psaltery', key, ring, v, release=.08)[:len(y)]
    y[:len(real)] += real*.42
    return y


# Brushes and small percussion

def swirl(rng, length, v):
    """A brush drawn round a coated head: noise whose colour and side follow the hand."""
    t = seconds(length+.1)
    turn = np.sin(np.pi*np.clip(t/length, 0, 1))
    y = np.zeros((len(t), 2))
    for c in range(2):
        low, high = noise(rng, len(t), [500, 2600]), noise(rng, len(t), [2400, 8200])
        side = .75+.25*np.sin(np.pi*2*t/length+(c*np.pi))
        y[:, c] = (low*.55+high*.45*turn)*turn**1.4*side
    return pad(y*v*.055)


def brush(rng, v, body=.12):
    """A brush tap: many wires landing over a few milliseconds, then the drum's own note."""
    t = seconds(.3)
    y = np.zeros((len(t), 2))
    for _ in range(18):
        i = round(abs(rng.normal(0, .0045))*RATE)
        y[i:] += stereo(noise(rng, len(t)-i, [900, 9000])*np.exp(-t[:len(t)-i]/rng.uniform(.004, .03)), rng.uniform(-.5, .5))*.05
    y += stereo(body*np.sin(TAU*192*t)*np.exp(-t/.05))
    return pad(y*v**1.3*.7)


def felt(rng, v, key=33):
    """Soft bass drum for slow music."""
    t = seconds(.42)
    y = np.sin(TAU*(hz(key)*t+.7*(1-np.exp(-t*42))))*np.exp(-t/.11)+.05*noise(rng, len(t), [200, 1800])*np.exp(-t/.006)
    return pad(y*np.minimum(1, t*700)*v*.55)


def thump(rng, v):
    """The band's kick without its beater click."""
    return pad(filt(band.kick(rng, 1.), 2600, order=1)*v*.5)


def joint(rng, v):
    """Wheel over a rail joint: steel, then the sleeper under it."""
    t = seconds(.32)
    y = sum(a*np.sin(TAU*f*t+rng.random()*6)*np.exp(-t/d) for f, a, d in ((523, .3, .03), (871, .22, .022), (1409, .16, .016), (2290, .07, .01)))
    y += np.sin(TAU*(62*t+.6*(1-np.exp(-t*60))))*np.exp(-t/.07)+.3*noise(rng, len(t), [180, 1300])*np.exp(-t/.016)
    return pad(np.tanh(1.2*y)*np.minimum(1, t*2500)*v*.4)


def chime(rng, key, v, life=.9):
    """Platform chime: a soft sine bell with one inharmonic partner."""
    t = seconds(life*4)
    y = sum(a*np.sin(TAU*hz(key)*r*t)*np.exp(-t/life/d) for r, a, d in ((1, 1, 1), (2, .28, .6), (3.01, .12, .3), (5.4, .05, .12)))
    return pad(y*np.minimum(1, t*400)*v*.26)


def rain(rng, length):
    """Rain on glass: a dark bed that wanders, and drops that never repeat."""
    n = round(length*RATE)
    y = np.zeros((n, 2))
    marks = np.arange(0, n+RATE, RATE)
    for c in range(2):
        for b, loud in (([250, 900], .35), ([900, 3200], .3), ([3200, 9000], .16)):
            y[:, c] += noise(rng, n, b)*loud*np.interp(np.arange(n), marks, rng.uniform(.6, 1., len(marks)))
    y *= .05
    for _ in range(int(length*9)):
        i = rng.integers(0, n-3000)
        t = np.arange(2400)/RATE
        f = rng.uniform(900, 3600)
        drop = np.sin(TAU*(f*t+f*.0009*(1-np.exp(-t*300))))*np.exp(-t/rng.uniform(.002, .008))*rng.exponential(.035)
        y[i:i+2400] += stereo(drop, rng.uniform(-.8, .8))
    return y
