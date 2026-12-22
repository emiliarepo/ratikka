"""The band: drums, bass, clavinet, guitar, brass, organ, strings and lead, all additive or noise models.

Every player takes a seeded generator and returns mono (n,) or stereo (n, 2) samples at 48 kHz.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT/'media/score'))
import studio
from studio import np

RATE = studio.RATE = 48000  # The instrument studio reads its own global when it plays.
CONTROL = 64
TAU = 2*np.pi


def hz(key):
    return 440 * 2**((key-69)/12)


def seconds(n):
    return np.arange(round(n*RATE))/RATE


def noise(rng, n, band):
    return studio.noise(rng, n, band)


def gate(t, attack, hold, release):
    return -np.expm1(-t/attack) * np.exp(-np.maximum(t-hold, 0)/release)


def additive(rng, freq, weight, harmonics=60):
    """Sum harmonics of a pitch curve. weight(h, frequency, t) returns a control-rate level."""
    n = len(freq)
    marks = np.arange(0, n+CONTROL, CONTROL)
    slow = freq[np.minimum(marks, n-1)]
    turn = np.exp(1j*TAU*np.cumsum(freq)/RATE)
    wave = np.ones(n, complex)
    y = np.zeros(n)
    for h in range(1, min(harmonics, int(15500/freq.max()))+1):
        wave *= turn
        level = np.broadcast_to(weight(h, h*slow, marks/RATE), marks.shape)
        phase = np.exp(1j*rng.uniform(-1.4, 1.4))
        y += (wave*phase).imag * np.interp(np.arange(n), marks, level)
    return y


def lowpass(f, cut, order=4, resonance=0):
    r = (f/cut)**order
    return 1/np.sqrt(1+r*r) * (1 + resonance*np.exp(-(np.log2(f/cut)/.28)**2))


# Drums

def kick(rng, v):
    t = seconds(.34)
    y = np.sin(TAU*(49*t + 2.1*(1-np.exp(-t*62)) + .55*(1-np.exp(-t*420)))) * gate(t, .0004, .055, .072)
    y += .24*noise(rng, len(t), [1700, 6500])*np.exp(-t/.0045)
    return np.tanh(2.1*y)*v


def snare(rng, v):
    t = seconds(.3)
    tone = np.sin(TAU*(188*t + .5*(1-np.exp(-t*90)))) * np.exp(-t/.052)
    tone += .55*np.sin(TAU*331*t)*np.exp(-t/.031)
    wires = noise(rng, len(t), [1300 + 700*v, 5000 + 6500*v]) * (np.exp(-t/(.03 + .055*v)) + .12*np.exp(-t/.11))
    y = np.tanh(1.7*(tone*.8 + wires*(.22 + .3*v)))
    if v > .75:  # Several hands clap on the backbeat only.
        for late in (.0, .009, .019):
            i = round(late*RATE)
            y[i:] += .27*noise(rng, len(t)-i, [900, 5200])*np.exp(-t[:len(t)-i]/(.006 if late < .015 else .06))
    return y*v**1.35


def hat(rng, v, ring=.028):
    t = seconds(ring*7)
    metal = sum(np.sign(np.sin(TAU*f*t + rng.random()*6)) for f in (3187, 4211, 5333, 6437, 7873, 9241))
    y = studio.filt(metal*.16 + .5*rng.standard_normal(len(t)), 6900 if ring < .1 else 5900, 'highpass', 3)
    return y*np.exp(-t/ring/(.6+.6*v))*np.minimum(1, t*3000)*v**1.4


def shaker(rng, v):
    t = seconds(.09)
    return noise(rng, len(t), [4800, 13500])*np.sin(np.pi*np.minimum(1, t/.085))**2*np.exp(-t/.05)*v*.5


def tom(rng, key, v):
    t = seconds(.42)
    f = hz(key)
    y = np.sin(TAU*(f*t + f*.02*(1-np.exp(-t*38)))) * np.exp(-t/.115)
    return np.tanh(1.6*(y + .16*noise(rng, len(t), [300, 3500])*np.exp(-t/.02)))*v


def crash(rng, v, ring=.75):
    t = seconds(ring*4.5)
    y = np.zeros((len(t), 2))
    for c in range(2):
        metal = sum(np.sin(TAU*f*t + rng.random()*6)*np.exp(-t/rng.uniform(.3, 1)/ring)
                    for f in rng.uniform(2600, 11500, 26))
        y[:, c] = metal*.07 + noise(rng, len(t), [3800, 14500])*np.exp(-t/ring/.7)*.42
    return y*np.minimum(1, t*900)[:, None]*v


# Pitched players

def bass(rng, key, hold, v, slide=0):
    """Finger and thumb on a round-wound string. slide is a starting offset in semitones."""
    t = seconds(hold+.09)
    f = hz(key) * 2**((slide*np.exp(-t/.034) + .22*v*np.exp(-t/.014))/12)
    pick, bright = rng.uniform(.15, .19), 520 + 2300*v**2
    level = lambda h, fh, tc: (np.abs(np.sin(np.pi*h*pick))/h**.72 * lowpass(fh, bright*(1+1.7*np.exp(-tc/.05)), 2)
                               * np.exp(-tc*(1.5+1.15*h)))
    y = additive(rng, f, level, 34)
    y += .34*np.sin(TAU*np.cumsum(f)/RATE)*np.exp(-t*1.4)
    if v > .84:  # Thumb slap: string against fret.
        y += .2*(v-.6)*noise(rng, len(t), [1500, 5200])*np.exp(-t/.007)
    return np.tanh(1.25*y)*1.2*gate(t, .0016, hold, .016)*v


def dead(rng, v):
    t = seconds(.07)
    return (.35*noise(rng, len(t), [160, 1500])*np.exp(-t/.011) + .5*np.sin(TAU*83*t)*np.exp(-t/.018))*np.minimum(1, t*2500)*v


def traction(rng, key, hold, v, cut):
    """Inverter bass: the motor's gear mesh with a resonant switching band on top."""
    t = seconds(hold+.06)
    f = np.full(len(t), hz(key))*2**(.15*np.exp(-t/.02)/12)
    level = lambda h, fh, tc: (1 if h % 2 else .55)/h**.8 * lowpass(fh, cut*(.55+1.1*np.exp(-tc/.07)), 3, 2.2)
    y = additive(rng, f, level, 48)
    return np.tanh(1.9*y + .5*np.sin(TAU*np.cumsum(f)/RATE))*gate(t, .002, hold, .014)*v


def clav(rng, keys, hold, v, wah=.5):
    t = seconds(hold+.05)
    top = 700 + 1900*wah
    out = np.zeros(len(t))
    for key in keys:
        level = lambda h, fh, tc: (np.abs(np.sin(np.pi*h*.13)*np.sin(np.pi*h*.31))/h**.22 * lowpass(fh, 5200*(.4+v), 2)
                                   * (.28 + 1.6*np.exp(-(np.log2(fh/(top*(.6+.9*np.exp(-tc/.07))))/.62)**2))
                                   * np.exp(-tc*(3.5+.42*h)))
        out += additive(rng, np.full(len(t), hz(key)*2**(rng.normal(0, .02)/12)), level, 44)
    out += .1*noise(rng, len(t), [1200, 6000])*np.exp(-t/.004)
    return np.tanh(1.3*out)*gate(t, .0011, hold, .011)*v


def guitar(rng, keys, hold, v, muted=False):
    """Clean single-coil ninths. Each stroke crosses the strings over a few milliseconds."""
    t = seconds(hold+.12)
    out = np.zeros((len(t), 2))
    order = keys if rng.random() < .6 else keys[::-1]
    for i, key in enumerate(order):
        delay = round((i*.0042 + abs(rng.normal(0, .0008)))*RATE)
        if muted:
            y = noise(rng, len(t), [hz(key)*2.2, hz(key)*9])*np.exp(-t/.012)*.5
        else:
            level = lambda h, fh, tc: np.abs(np.sin(np.pi*h*.09))/h**.55*lowpass(fh, 2600+3800*v, 2)*np.exp(-tc*(4+.8*h))
            y = additive(rng, np.full(len(t), hz(key)*2**(rng.normal(0, .025)/12)), level, 30)
        pan = .5 - .12*i
        out[delay:] += y[:len(t)-delay, None]*np.sqrt([1-pan, 1+pan])
    return np.tanh(1.2*out)*gate(t, .0009, hold, .02)[:, None]*v


def brass(rng, keys, hold, v, fall=False):
    """Two players a note: a scooped attack, brightness that follows breath, and falls."""
    tail = .3 if fall else .1
    t = seconds(hold+tail)
    out = np.zeros((len(t), 2))
    breath = gate(t, .013, hold, .1 if fall else .028)*(.74+.26*np.exp(-t/.09))
    for i, key in enumerate(keys):
        for player in range(2):
            bend = -1.1*np.exp(-t/rng.uniform(.014, .024)) + rng.normal(0, .055)
            bend += .13*np.sin(TAU*5.3*t + rng.random()*6)*np.clip((t-.28)/.3, 0, 1)
            if fall:
                bend -= 7*np.clip((t-hold*.55)/(hold*.45+tail), 0, 1)**1.5
            slow = breath[::CONTROL]
            def level(h, fh, tc):
                b = np.interp(tc, np.arange(len(slow))*CONTROL/RATE, slow)
                return h**-.62*lowpass(fh, 700+4700*v*b**1.7, 2)*(1+.8*np.exp(-(np.log2(fh/1350)/.5)**2))
            y = additive(rng, hz(key)*2**(bend/12), level, 36)
            pan = np.clip((i-(len(keys)-1)/2)*.28 + (.2 if player else -.2), -.8, .8)
            late = round(abs(rng.normal(0, .0025))*RATE)
            out[late:] += y[:len(t)-late, None]*np.sqrt([1-pan, 1+pan])
    out += (.05*noise(rng, len(t), [1500, 7000])*np.exp(-t/.02))[:, None]
    return np.tanh(.62*out*breath[:, None])*v


def organ(rng, keys, hold, v):
    t = seconds(hold+.05)
    spin = np.sin(TAU*6.6*t + rng.random()*6)
    y = np.zeros(len(t))
    for key in keys:
        phase = TAU*hz(key)*t + .22*spin
        y += sum(a*np.sin(phase*r) for r, a in ((.5, .45), (1, .8), (1.5, .5), (2, .42), (3, .16), (4, .12)))
        y += .5*np.sin(phase*3)*np.exp(-t/.06)
    y = np.tanh(.5*y)*gate(t, .004, hold, .012)*v
    return np.stack([y*(1+.25*spin), y*(1-.25*spin)], 1)


def strings(rng, keys, hold, v, attack=.05):
    t = seconds(hold+.28)
    out = np.zeros((len(t), 2))
    for key in keys:
        for desk in range(4):
            bend = rng.normal(0, .07) + .11*np.sin(TAU*rng.uniform(5, 6)*t + rng.random()*6)*np.minimum(1, t/.25)
            level = lambda h, fh, tc: 1/h*lowpass(fh, 1900+3600*v, 1)*(1+.5*np.exp(-(np.log2(fh/2700)/.4)**2))
            pan = desk*.5-.75
            out += additive(rng, hz(key)*2**(bend/12), level, 26)[:, None]*np.sqrt([1-pan, 1+pan])
    return out*gate(t, attack, hold, .09)[:, None]*v*.3


def lead(rng, key, hold, v, origin=None):
    """A talking monosynth. origin is the previous key for a short portamento."""
    t = seconds(hold+.07)
    glide = 0 if origin is None else np.clip(origin-key, -7, 7)
    bend = glide*np.exp(-t/.022) + .24*np.sin(TAU*5.7*t)*np.clip((t-.16)/.2, 0, 1)
    def level(h, fh, tc):
        # The mouth opens from "oo" to "ah" over the first tenth of a second.
        a, b = 420+330*(1-np.exp(-tc/.06)), 900+500*(1-np.exp(-tc/.09))
        mouth = np.exp(-(np.log2(fh/a)/.45)**2) + .85*np.exp(-(np.log2(fh/b)/.3)**2)
        return h**-.5*(.2*lowpass(fh, 3400, 1) + mouth + .28*np.exp(-(np.log2(fh/2900)/.22)**2))
    y = sum(additive(rng, hz(key)*2**((bend+d)/12), level, 40) for d in (-.045, .05))
    return np.tanh(.8*y)*gate(t, .005, hold, .018)*v


def ensemble(rng, key, hold, v, part):
    """The game studio's own bowed strings (s), air pad (a), piano (p) and kantele (k)."""
    if part in 'sa':
        return studio.sustain(rng, hz(key), hold, v, part == 'a')
    return studio.strike(rng, key, hz(key), hold, v, part)
