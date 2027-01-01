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


def accordion(rng, keys, hold, v, mark, reeds=3):
    """Free reeds, three a note. Harmonics reach about 10 kHz. The beat between the reeds narrows towards the top, by a
    third an octave, low reeds speak later than high ones, and pressure pulls the pitch down a few cents.
    """
    t = seconds(hold+.16)
    out = np.zeros((len(t), 2))
    for key in keys:
        wide = 13*(2/3)**((key-69)/12)
        speak = .009+.02*2**(-(key-57)/12)*(1.25-.5*v)
        finger = rng.uniform(0, .007)  # No two fingers of a chord land together.
        for cents, pan in ((0, 0), (-.9*wide, -.4), (wide, .4))[:reeds]:
            drift = np.interp(t, np.linspace(0, t[-1], 6), rng.normal(0, 1.1, 6))
            bend = (cents+drift-6*v-16*np.exp(-t/(1.3*speak)))/1200
            late = finger+rng.uniform(0, .004)
            level = lambda h, fh, tc: (h**-.5*(1 if h % 2 else .8)*lowpass(fh, 1700+2600*v*(.75+.25*np.minimum(1, tc/.09)), 2.1)
                                       * (1+.7*np.exp(-(np.log2(fh/1400)/.45)**2)+.45*np.exp(-(np.log2(fh/3100)/.35)**2)))
            shape = gate(np.maximum(0, t-late), speak, max(.02, hold-late), .016+.05*2**(-(key-45)/12))
            out += (additive(rng, hz(key)*2**bend, level, 40)*shape)[:, None]*np.sqrt([1-pan, 1+pan])*(.6 if cents == 0 else .72)
        i = round(finger*RATE)  # The button goes down, and comes up again.
        press = noise(rng, len(t)-i, [300, 3600])*np.exp(-seconds((len(t)-i)/RATE)[:len(t)-i]/.006)
        out[i:] += .05*press[:, None]
        up = round(hold*RATE)
        out[up:] += .02*press[:len(t)-up, None]
    return np.tanh(.3*out)*v


def solo(rng, keys, hold, v, mark):
    return accordion(rng, keys, hold, v, mark, 1)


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
    for i, key in enumerate(keys):
        for player in range(2):
            start = rng.uniform(.024, .04)
            breath = gate(t, start, hold, .055)*(.85+.15*np.minimum(1, t/.35))
            breath *= 1+v*(.3*np.exp(-((t-start*1.6)/.012)**2)-.22*np.exp(-((t-start*2.5)/.015)**2))
            slow = breath[::band.CONTROL]
            bend = -.5*np.exp(-t/.03)+rng.normal(0, .05)+.07*np.sin(TAU*4.8*t+rng.random()*6)*np.clip((t-.3)/.4, 0, 1)
            def level(h, fh, tc):
                b = np.interp(tc, np.arange(len(slow))*band.CONTROL/RATE, slow)
                return h**-.75*lowpass(fh, 480+3900*v**2*b**2, 2)*(1+1.1*np.exp(-(np.log2(fh/450)/.45)**2))
            pan = np.clip((i-(len(keys)-1)/2)*.25+(.25 if player else -.25), -.8, .8)
            out += (additive(rng, hz(key)*2**(bend/12), level, 24)*breath)[:, None]*np.sqrt([1-pan, 1+pan])*(.6 if player else 1)
    return 2*np.tanh(.2*out)*v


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


def path(rng, t, keys, notes, glide, speak):
    """Pitch and strength of one breath over several notes. notes holds start, length, strength and a slide in seconds,
    speak is how long the instrument takes to answer."""
    pitch = np.full(len(t), float(keys[0]))
    level = np.zeros(len(t))
    for i, (key, (at, length, v, slide)) in enumerate(zip(keys, notes)):
        before = keys[i-1] if i else key-1.3
        ready = notes[i-1][0]+notes[i-1][1] if i else -1
        tongued = at-ready > .03 or key == before
        wide = slide or glide*(.7+.06*abs(key-before))*rng.uniform(.85, 1.2)
        middle = at+(.012 if not slide else 0)
        u = np.clip((t-middle)/wide+.5, 0, 1)
        here = t >= middle-wide/2
        pitch[here] = before+(key+rng.normal(0, .05)-before)*(.5-.5*np.cos(np.pi*u[here]))
        on = (t >= at) & (t < at+length)
        level[on] = v*(1.04-.2*(t[on]-at)/length)
        if tongued:
            level *= 1-.9*np.exp(-((t-at)/(.4*speak))**2)
        else:
            level *= 1-.3*np.exp(-((t-at)/.02)**2)
        late = np.clip((t-at-.2)/.28, 0, 1)*(t < at+length+.05)*(t >= at)
        pitch += late*.2*np.sin(TAU*rng.uniform(4.9, 5.9)*(t-at)+rng.random()*2)*min(1, length/.5)
    marks = np.arange(0, t[-1]+.3, .25)
    pitch += np.interp(t, marks, rng.normal(0, .045, len(marks)))
    level *= 1+np.interp(t, marks/2, rng.normal(0, .05, len(marks)))
    k = np.hanning(round(1.7*speak*RATE))
    return pitch, np.convolve(level, k/k.sum(), 'same')


def alone(hold, v, mark):
    return mark if isinstance(mark, list) else [[0, hold, v, 0]]


def whistler(rng, keys, hold, v, mark):
    """Lips and breath: nearly a pure tone, gliding from note to note, with air around it."""
    t = seconds(hold+.12)
    pitch, level = path(rng, t, keys, alone(hold, v, mark), .07, .028)
    f = hz(pitch)
    turn = TAU*np.cumsum(f)/RATE
    y = np.sin(turn)+.022*np.sin(2*turn+.6)*level+.006*np.sin(3*turn)
    air = tram.hiss(rng, f, 260)*.07+noise(rng, len(t), [2200, 9000])*.04
    return y*level+air*level**.6*(level > .004)


def inhale(rng, keys, hold, v, mark):
    """A breath before the tune."""
    t = seconds(hold)
    u = t/hold
    return (tram.hiss(rng, 900+1500*u, 1100)+.5*noise(rng, len(t), [2500, 7000]))*np.sin(np.pi*u**1.6)**2*v*.3


def trombone(rng, keys, hold, v, mark):
    """One player and one slide. The sound opens with the breath, and the long positions take their time."""
    t = seconds(hold+.14)
    pitch, level = path(rng, t, keys, alone(hold, v, mark), .05, .05)
    slow = level[::band.CONTROL]
    def colour(h, fh, tc):
        b = np.interp(tc, np.arange(len(slow))*band.CONTROL/RATE, slow)
        return b*h**-.55*lowpass(fh, 450+4200*b**1.7, 2)*(1+1.2*np.exp(-(np.log2(fh/690)/.45)**2))
    y = additive(rng, hz(pitch), colour, 40)
    return 1.6*np.tanh(.5*y)+.01*noise(rng, len(t), [700, 5000])*level


def squall(rng, keys, hold, v, mark):
    """A gust through the brass: a chord that swells, sharpens and is gone."""
    t = seconds(hold+.05)
    u = np.minimum(1, t/hold)
    push = (np.sin(np.pi*u**1.5)**1.4)[::band.CONTROL]
    out = np.zeros((len(t), 2))
    for i, key in enumerate(keys):
        for player in range(2):
            bend = .45*np.sin(np.pi*u**1.5)+rng.normal(0, .07)+.1*np.sin(TAU*rng.uniform(5, 7)*t)*u
            def level(h, fh, tc):
                b = np.interp(tc, np.arange(len(push))*band.CONTROL/RATE, push)
                return b*h**-.6*lowpass(fh, 350+4300*v*b**1.6, 2)*(1+np.exp(-(np.log2(fh/600)/.5)**2))
            pan = np.clip((i-(len(keys)-1)/2)*.4+(.15 if player else -.15), -.8, .8)
            out += additive(rng, hz(key)*2**(bend/12), level, 30)[:, None]*np.sqrt([1-pan, 1+pan])
    return np.tanh(.6*out)*v


def signal_horn(rng, keys, hold, v, mark):
    """The horn of a commuter train, tuned to the chord it meets."""
    t = seconds(hold+.2)
    y = np.zeros(len(t))
    for key in keys:
        f = hz(key)*2**((-.5*np.exp(-t/.03)+rng.normal(0, .04))/12)
        y += additive(rng, f, lambda h, fh, tc: h**-.35*lowpass(fh, 2400, 1.5)*(1+.8*np.exp(-(np.log2(fh/1100)/.5)**2)), 24)
    return np.tanh(.5*y)*gate(t, .022, hold, .05)*v


def bicycle(rng, keys, hold, v, mark):
    """A thumb on a bicycle bell: the same cup struck a few times a good deal faster than one can count."""
    t = seconds(.9)
    y = np.zeros(len(t))
    for i in range(5):
        k = round(i*.052*RATE*rng.uniform(.95, 1.05))
        u = t[:len(t)-k]
        y[k:] += sum(a*np.sin(TAU*f*u+i)*np.exp(-u/d) for f, a, d in ((2637, 1, .2), (2651, .6, .17), (5410, .4, .07), (8300, .2, .03)))*(1-.12*i)
    return y*np.minimum(1, t*3000)*v*.5


def heel(rng, keys, hold, v, mark):
    """A shoe on paving."""
    t = seconds(.16)
    y = .8*np.sin(TAU*(155*t+1.1*(1-np.exp(-t*60))))*np.exp(-t/.018)+.5*noise(rng, len(t), [900, 5200])*np.exp(-t/.006)
    k = round(.041*RATE)  # Then the toe.
    y[k:] += .35*noise(rng, len(t)-k, [1500, 6000])*np.exp(-t[:len(t)-k]/.008)
    return y*np.minimum(1, t*2500)*v


def box(rng, keys, hold, v, mark):
    """A tooth of a music box: a steel reed, clamped at one end, and the tick of the pin that lets it go."""
    t = seconds(1.6)
    out = np.zeros(len(t))
    for key in keys:
        f = hz(key)*2**(rng.normal(0, .03)/12)
        out += sum(a*np.sin(TAU*f*r*t)*np.exp(-t/d) for r, a, d in ((1, 1, .5), (2.005, .1, .3), (6.27, .13, .05), (17.5, .04, .012)) if f*r < 16000)
        out += .05*noise(rng, len(t), [2500, 8000])*np.exp(-t/.002)
    return out*np.minimum(1, t*2500)*v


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
    upright=upright, accordion=accordion, solo=solo, inhale=inhale, trombone=trombone, squall=squall, signal=signal_horn,
    bicycle=bicycle, heel=heel, box=box, glock=glock, whistler=whistler,
    bass=lambda rng, keys, hold, v, mark: band.bass(rng, keys[0], hold, v),
    traction=lambda rng, keys, hold, v, mark: band.traction(rng, keys[0], hold, v, 260+1500*v**2),
    clav=lambda rng, keys, hold, v, mark: band.clav(rng, keys, hold, v, .4+.3*v),
    guitar=lambda rng, keys, hold, v, mark: band.guitar(rng, keys, hold, v, mark == 'x'),
    organ=lambda rng, keys, hold, v, mark: band.organ(rng, keys, hold, v),
    brass=lambda rng, keys, hold, v, mark: band.brass(rng, keys, hold, v, mark == 'f'),
    lead=lambda rng, keys, hold, v, mark: band.lead(rng, keys[0], hold, v, mark or None))
for name, effect in tram.EFFECTS.items():
    PLAYERS['fx-'+name] = lambda rng, keys, hold, v, mark, effect=effect: (lambda y: y/np.abs(y).max()*v)(effect(rng, hold))
