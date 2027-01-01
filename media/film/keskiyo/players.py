"""Players of the midnight sketches: the band of Virroitin, the tram, and a few new ones.

Every player takes (rng, keys, hold in seconds, strength, mark) and returns mono or stereo samples at 48 kHz.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'virroitin'))
import band
import tram
from band import RATE, TAU, additive, gate, hz, lowpass, noise, np, seconds, studio


def each(play):
    """A player of one note plays a chord note by note, spread a little across the picture."""
    def chord(rng, keys, hold, v, mark):
        parts = [play(rng, key, hold, v, mark) for key in keys]
        out = np.zeros((max(map(len, parts)), 2))
        for i, y in enumerate(parts):
            pan = (i-(len(parts)-1)/2)*.3
            out[:len(y)] += (y if y.ndim == 2 else y[:, None])*np.sqrt([1-pan, 1+pan])
        return out
    return chord


def accordion(rng, keys, hold, v, mark):
    """Three reeds a note, tuned apart so that they beat. The bellows swell and lean into accents."""
    t = seconds(hold+.09)
    out = np.zeros((len(t), 2))
    push = gate(t, .014, hold, .024)*(.8+.2*np.exp(-t/.07)+.12*np.minimum(1, t/.5))
    for key in keys:
        for reed, (cents, pan) in enumerate(((-13, -.4), (0, 0), (12, .4))):
            bend = (cents+rng.normal(0, 1.5)-14*np.exp(-t/.012))/1200
            level = lambda h, fh, tc: ((1 if h % 2 else .7)/h**.62*lowpass(fh, 1900+3000*v, 1)
                                       * (1+.9*np.exp(-(np.log2(fh/1500)/.45)**2)+.5*np.exp(-(np.log2(fh/3300)/.3)**2)))
            out += additive(rng, hz(key)*2**bend, level, 26)[:, None]*np.sqrt([1-pan, 1+pan])*(.75 if reed else .6)
    out += (.035*noise(rng, len(t), [900, 4500])*np.exp(-t/.007))[:, None]  # The button under the finger.
    return np.tanh(.3*out)*push[:, None]*v


def upright(rng, keys, hold, v, mark):
    """A plucked gut string: a soft finger, a growl that opens and closes, and a wooden thump."""
    t = seconds(hold+.12)
    f = hz(keys[0])*2**((.3*v*np.exp(-t/.02)-.02)/12)
    pick = rng.uniform(.21, .27)
    level = lambda h, fh, tc: (abs(np.sin(np.pi*h*pick))/h**.95*lowpass(fh, 620+1300*v, 2)*np.exp(-tc*(2.1+.7*h))
                               * (1+.9*np.exp(-(np.log2(fh/(380+500*np.exp(-tc/.12)))/.4)**2)))
    y = additive(rng, f, level, 24)+.45*np.sin(TAU*np.cumsum(f)/RATE)*np.exp(-t*2.4)
    y += .3*noise(rng, len(t), [90, 420])*np.exp(-t/.016)+.05*noise(rng, len(t), [900, 3200])*np.exp(-t/.005)
    return np.tanh(1.3*y)*gate(t, .0025, hold, .035)*v


def reese(rng, keys, hold, v, mark):
    """Two motors a hair apart over a clean sub. The filter opens with the strength of the note."""
    t = seconds(hold+.05)
    f = np.full(len(t), hz(keys[0]))
    level = lambda h, fh, tc: h**-.9*lowpass(fh, 260+900*v*(.55+.45*np.sin(2.2*tc+.6)), 2, 1.1)
    side = [additive(rng, f*2**(d/12), level, 32) for d in (-.11, .1)]
    wide = np.stack([side[0]+.55*side[1], side[1]+.55*side[0]], 1)
    sub = np.sin(TAU*np.cumsum(f)/RATE)
    # Below 120 Hz only the sub speaks, so that the beating stays out of the floor.
    wide = studio.signal.sosfilt(studio.signal.butter(2, 120, 'highpass', fs=RATE, output='sos'), wide, axis=0)
    return np.tanh(.75*wide+.95*sub[:, None])*gate(t, .004, hold, .02)[:, None]*v


def cello(rng, keys, hold, v, mark):
    """Short bows from the low desks: bite, then body."""
    t = seconds(hold+.14)
    out = np.zeros((len(t), 2))
    for key in keys:
        for desk in range(3):
            bend = rng.normal(0, .05)-.18*np.exp(-t/.012)
            level = lambda h, fh, tc: (h**-.75*lowpass(fh, 900+3300*v*(.45+.55*np.exp(-tc/.06)), 2)
                                       * (1+.8*np.exp(-(np.log2(fh/480)/.4)**2)+.6*np.exp(-(np.log2(fh/1500)/.4)**2)))
            pan = -.45+.3*desk
            late = round(rng.uniform(0, .005)*RATE)
            y = additive(rng, hz(key)*2**(bend/12), level, 30)
            out[late:] += y[:len(t)-late, None]*np.sqrt([1-pan, 1+pan])
    out += (.12*noise(rng, len(t), [1200, 5200])*np.exp(-t/.018))[:, None]
    return np.tanh(.55*out)*gate(t, .006, hold, .045)[:, None]*v


def violins(rng, keys, hold, v, mark):
    return band.strings(rng, keys, hold, v, .02 if hold < .3 else .035)


def horn(rng, keys, hold, v, mark):
    """Round brass with a slow lip. Loud notes get an edge."""
    t = seconds(hold+.2)
    out = np.zeros((len(t), 2))
    breath = gate(t, .03, hold, .06)*(.85+.15*np.minimum(1, t/.35))
    slow = breath[::band.CONTROL]
    for i, key in enumerate(keys):
        for player in range(2):
            bend = -.5*np.exp(-t/.03)+rng.normal(0, .05)+.07*np.sin(TAU*4.8*t+rng.random()*6)*np.clip((t-.3)/.4, 0, 1)
            def level(h, fh, tc):
                b = np.interp(tc, np.arange(len(slow))*band.CONTROL/RATE, slow)
                return h**-.8*lowpass(fh, 420+2500*v**2*b**2, 2)*(1+.6*np.exp(-(np.log2(fh/520)/.5)**2))
            pan = np.clip((i-(len(keys)-1)/2)*.25+(.25 if player else -.25), -.8, .8)
            out += additive(rng, hz(key)*2**(bend/12), level, 24)[:, None]*np.sqrt([1-pan, 1+pan])
    return np.tanh(.5*out)*breath[:, None]*v


def timpani(rng, keys, hold, v, mark):
    """A kettle: its five ringing modes stand almost in harmony above the note."""
    t = seconds(1.5)
    f = hz(keys[0])
    y = sum(a*np.sin(TAU*f*r*(t+.0007*np.exp(-t*40))+rng.random())*np.exp(-t/d)
            for r, a, d in ((1, 1, .55), (1.5, .6, .42), (1.98, .4, .3), (2.44, .25, .2), (2.9, .15, .15)))
    y += .7*noise(rng, len(t), [70, 260])*np.exp(-t/.03)+.16*noise(rng, len(t), [900, 3800])*np.exp(-t/.007)
    return np.tanh(1.2*y)*np.minimum(1, t*900)*np.exp(-np.maximum(0, t-hold)/.25)*v


def glock(rng, keys, hold, v, mark):
    t = seconds(1.3)
    out = np.zeros(len(t))
    for key in keys:
        out += sum(a*np.sin(TAU*hz(key)*r*t)*np.exp(-t/d) for r, a, d in ((1, 1, .42), (2.756, .35, .16), (5.4, .16, .06)))
    return (out+.1*noise(rng, len(t), [3000, 9000])*np.exp(-t/.003))*np.minimum(1, t*3000)*v


def whistler(rng, keys, hold, v, mark):
    """Somebody whistles while they wait. mark is the note they come from."""
    t = seconds(hold+.06)
    slide = np.clip((mark or keys[0]-2)-keys[0], -5, 5)
    bend = slide*np.exp(-t/.028)+.22*np.sin(TAU*5.4*t+rng.random())*np.clip((t-.18)/.25, 0, 1)+rng.normal(0, .04)
    f = hz(keys[0])*2**(bend/12)
    y = np.sin(TAU*np.cumsum(f)/RATE)+.05*np.sin(2*TAU*np.cumsum(f)/RATE)
    return (y+.055*noise(rng, len(t), [1200, 5500]))*gate(t, .022, hold, .022)*v


def swish(rng, keys, hold, v, mark):
    """A wire brush drawn over the drum."""
    t = seconds(hold+.05)
    u = np.minimum(1, t/hold)
    return noise(rng, len(t), [1500, 7500])*np.sin(np.pi*u**.7)**1.5*v*.5


def tap(rng, keys, hold, v, mark):
    """The same brush, slapped."""
    t = seconds(.2)
    y = noise(rng, len(t), [700, 8000])*(np.exp(-t/.02)+.25*np.exp(-t/.07))+.6*np.sin(TAU*205*t)*np.exp(-t/.035)
    return np.tanh(y)*np.minimum(1, t*1500)*v**1.2


def drum(play, *args):
    return lambda rng, keys, hold, v, mark: play(rng, v, *args)


def key(name):
    """One of the game's own instruments, or the tram, a note at a time."""
    return each(lambda rng, k, hold, v, mark: band.ensemble(rng, k, hold, v, name))


def click(rng, keys, hold, v, mark):
    return tram.layer((0, tram.points(rng, v)), (0, .4*tram.chime(rng, 83, v, .12)))


PLAYERS = dict(
    kick=drum(band.kick), snare=drum(band.snare), hat=drum(band.hat), open=drum(band.hat, .16), shaker=drum(band.shaker),
    crash=drum(band.crash), tom=each(lambda rng, k, hold, v, mark: band.tom(rng, k, v)), timpani=timpani, tap=tap, swish=swish,
    joint=drum(tram.joint), points=drum(tram.points), click=click,
    bell=each(lambda rng, k, hold, v, mark: tram.bell(rng, k, max(.5, hold/1.2))*v),
    chime=each(lambda rng, k, hold, v, mark: tram.chime(rng, k, v, max(.2, hold))),
    kantele=key('k'), air=key('a'), bow=key('s'), piano=key('p'), cello=cello, violins=violins, horn=horn, reese=reese,
    upright=upright, accordion=accordion, glock=glock, whistler=whistler,
    bass=lambda rng, keys, hold, v, mark: band.bass(rng, keys[0], hold, v),
    traction=lambda rng, keys, hold, v, mark: band.traction(rng, keys[0], hold, v, 260+1500*v**2),
    clav=lambda rng, keys, hold, v, mark: band.clav(rng, keys, hold, v, .4+.3*v),
    guitar=lambda rng, keys, hold, v, mark: band.guitar(rng, keys, hold, v, mark == 'x'),
    organ=lambda rng, keys, hold, v, mark: band.organ(rng, keys, hold, v),
    brass=lambda rng, keys, hold, v, mark: band.brass(rng, keys, hold, v, mark == 'f'),
    lead=lambda rng, keys, hold, v, mark: band.lead(rng, keys[0], hold, v, mark or None))
for name, effect in tram.EFFECTS.items():
    PLAYERS['fx-'+name] = lambda rng, keys, hold, v, mark, effect=effect: (lambda y: y/np.abs(y).max()*v)(effect(rng, hold))
