"""The tram's own voice. Partials and envelopes follow src/audio/index.ts and src/metro/sound/index.ts."""
from band import RATE, TAU, additive, gate, hz, lowpass, noise, np, seconds, studio

BELL = [(712, .097, 2.4), (716, .051, 1.9), (1093, .061, 1.52), (1851, .042, .85), (2834, .021, .51), (4176, .011, .23)]


def hiss(rng, centre, width):
    """Noise around a moving centre frequency."""
    n = len(centre)
    base = studio.filt(rng.standard_normal(n), width/2)+1j*studio.filt(rng.standard_normal(n), width/2)
    y = (base*np.exp(1j*TAU*np.cumsum(centre)/RATE)).real
    return y/np.std(y)


def hit(rng, start, level, duration, q=0, end=None, attack=.004):
    """The game's transient: a sine, or band noise when q is set, on an exponential fade."""
    t = seconds(duration)
    f = start*((end or start)/start)**np.minimum(1, t/(duration*.7))
    y = hiss(rng, f, start/q) if q else np.sin(TAU*np.cumsum(f)/RATE)
    fade = np.minimum(1, t/attack)*np.exp(-9*np.maximum(0, t-attack)/duration)
    return y*fade*np.minimum(1, (duration-t)/.004)*level


def layer(*parts):
    """Mix (seconds, samples) pairs."""
    parts = [(round(at*RATE), y if y.ndim == 2 else np.repeat(y[:, None], 2, 1)) for at, y in parts]
    out = np.zeros((max(i+len(y) for i, y in parts), 2))
    for i, y in parts:
        out[i:i+len(y)] += y
    return out


def bell(rng, note=None, ring=1.):
    """The Artic bell, or the same casting retuned so its strike lands on a note."""
    ratio = 1 if note is None else hz(note)/712
    t = seconds(2.6*ring)
    y = sum(a*np.sin(TAU*f*ratio*t)*np.exp(-6*t/(d*ring)) for f, a, d in BELL if f*ratio < 15000)
    y[:round(.067*RATE)] += .13*noise(rng, round(.067*RATE), [1900, 3500])*np.exp(-seconds(.067)/.009)
    return y*np.minimum(1, t*2500)*np.minimum(1, (t[-1]-t)/.05)*4


def joint(rng, v):
    """One wheel over a rail joint."""
    t = seconds(.24)
    low = np.sin(TAU*(78*t + 2.4*(1-np.exp(-t*21))))*np.exp(-t/.045)
    return np.tanh(1.5*(low + .42*noise(rng, len(t), [700, 2600])*np.exp(-t/.016)))*np.minimum(1, t*2500)*v


def points(rng, v):
    """The point blade meets the stock rail, with the detector click just after."""
    t = seconds(.1)
    y = (.6*noise(rng, len(t), [1900, 7000])*np.exp(-t/.0035) + .5*np.sin(TAU*2380*t)*np.exp(-t/.011)
         + .3*np.sin(TAU*1310*t)*np.exp(-t/.016))
    i = round(.014*RATE)
    y[i:] += .35*y[:-i]
    return y*v


def chime(rng, note, v, ring=.42):
    """The door chime's two sine partials."""
    t = seconds(ring)
    f = hz(note)
    return (np.sin(TAU*f*t) + .2*np.sin(TAU*2*f*t)*np.exp(-t*9))*gate(t, .009, .03, ring/6)*np.minimum(1, (ring-t)/.02)*v


# Picture effects. Each takes (rng, seconds) and returns samples near unit peak. See cues.tsv.

def pantograph(rng, length):
    t = seconds(length)
    u = t/length
    f = 58+74*u**.7 + 4*np.sin(TAU*3.1*t)
    servo = additive(rng, f, lambda h, fh, tc: h**-.8*lowpass(fh, 1500, 2), 22)
    rattle = noise(rng, len(t), [900, 4200])*np.maximum(0, np.sin(TAU*13*t))**12
    return (.4*servo + .09*rattle)*np.minimum(1, t/.08)*np.minimum(1, (length-t)/.02)


def hum(rng, length):
    t = seconds(length)
    y = sum(a*np.sin(TAU*100*h*t + rng.random()*6) for h, a in ((1, .9), (2, .6), (3, .5), (5, .2), (6, .32), (9, .15), (12, .13)))
    crackle = noise(rng, len(t), [2400, 9000])*np.maximum(0, np.sin(TAU*50*t))**9*(rng.random(len(t)//2400+1)**3).repeat(2400)[:len(t)]
    return (.42*y*(.8+.2*np.sin(TAU*.7*t)) + .35*crackle)*np.minimum(1, t/.6)*np.minimum(1, (length-t)/.25)


def contact(rng, length):
    return layer((0, hit(rng, 120, .9, .5, end=52)), (0, hit(rng, 640, .2, .7)), (0, hit(rng, 1571, .14, 1.1)),
                 (0, hit(rng, 1900, .4, .12, 1.1)), (.012, .8*spark(rng, length)))


def spark(rng, length):
    t = seconds(length)
    y = np.zeros((len(t), 2))
    for at in np.sort(rng.beta(1, 2.6, round(26*length)+4))*length*.8:
        i = round(at*RATE)
        n = min(len(t)-i, round(rng.uniform(.003, .02)*RATE))
        snap = noise(rng, n+400, [2200, 13000])[:n]*np.exp(-np.arange(n)/(n/4))*rng.uniform(.25, 1)
        pan = rng.uniform(-.7, .7)
        y[i:i+n] += snap[:, None]*np.sqrt([1-pan, 1+pan])
    buzz = noise(rng, len(t), [1500, 8000])*(np.sin(TAU*100*t) > .3)*np.exp(-t/(.22*length))*.3
    return (y+buzz[:, None])*np.minimum(1, t*4000)[:, None]*np.minimum(1, (length-t)/.02)[:, None]*.4


def breaker(rng, length):
    """A street section comes alive: contactor, then the transformer's swell."""
    t = seconds(length)
    y = sum(a*np.sin(TAU*f*t) for f, a in ((100, .5), (200, .4), (400, .16), (800, .07)))
    return layer((0, hit(rng, 190, .8, .3, end=62)), (0, hit(rng, 1500, .4, .09, 1.2)),
                 (0, .4*y*gate(t, .03, length*.4, length*.12)))


def riser(rng, length):
    t = seconds(length)
    u = t/length
    y = np.stack([hiss(rng, 350*22**u, 900+2500*u[-1]) for _ in 'LR'], 1)*.24
    tone = additive(rng, 110*4**(u**1.5), lambda h, fh, tc: h**-1*lowpass(fh, 3000, 1), 20)
    return (y+.2*tone[:, None])*(u**2.2*np.minimum(1, (length-t)/.006))[:, None]


def whoosh(rng, length):
    t = seconds(length)
    u = t/length
    y = hiss(rng, 380+2700*np.sin(np.pi*u)**2, 1500)*np.sin(np.pi*u**1.35)**2*.4
    pan = np.clip(2*u-1, -1, 1)*.8
    return y[:, None]*np.sqrt(np.stack([1-pan, 1+pan], 1))


def impact(rng, length):
    t = seconds(length)
    low = np.sin(TAU*(33*t+3.4*(1-np.exp(-t*17))))*np.exp(-t/(length*.16))
    return layer((0, .8*low), (0, .3*noise(rng, len(t), [180, 3800])*np.exp(-t/.09)*np.minimum(1, t*2000)))


def doors(rng, length):
    return layer((0, hit(rng, 740, .5, .42)), (.15, hit(rng, 988, .5, .42)),
                 (.3, hit(rng, 700, .25, max(.4, length-.3), 1.2, 1150, .09)))


def tram_bell(rng, length):
    return bell(rng, ring=max(1, length/2.6))


def double_bell(rng, length):
    return layer((0, bell(rng)), (.2333, .8*bell(rng)))


def last_bell(rng, length):
    """The final bell sits on F sharp, 67 cents above the real casting and in the last chord's key."""
    y = bell(rng, 78, length/2.6)
    return np.stack([y, np.roll(y, 23)*.94], 1)


def run(rng, length):
    """A tram passes: traction sweep, wheel noise, two bogies over a joint."""
    t = seconds(length)
    u = t/length
    v = 5+9*u
    motor = .22*np.sin(TAU*np.cumsum(89+v*36)/RATE)+.1*np.sin(TAU*np.cumsum(755+v*26)/RATE)
    y = (motor+.2*noise(rng, len(t), [90, 900])+.07*noise(rng, len(t), [900, 4000]))*np.sin(np.pi*u)**1.5
    pan = (2*u-1)*.85
    y = y[:, None]*np.sqrt(np.stack([1-pan, 1+pan], 1))
    return layer((0, y), *((length*.42+d, .35*joint(rng, 1)) for d in (0, .1, .42, .52)))


def block(rng, length):
    """Dressed granite set down on granite."""
    return layer((0, hit(rng, 150, .8, .22, end=74)), (0, hit(rng, 820, .3, .1, 2)), (.004, hit(rng, 2700, .3, .05, 1.2)),
                 (.02, hit(rng, 1720, .1, .2)))


def tunnel(rng, length):
    t = seconds(length)
    u = t/length
    y = np.stack([hiss(rng, 260+260*u+40*np.sin(TAU*.8*t+c), 420) for c in (0, 1.4)], 1)*.24
    whine = .07*np.sin(TAU*np.cumsum(648+15*(6+12*u)*2)/RATE)+.09*np.sin(TAU*np.cumsum(91+34*(5+9*u))/RATE)
    return (y+whine[:, None])*np.minimum(1, t/.25)[:, None]*np.minimum(1, (length-t)/.12)[:, None]


def metro_joint(rng, length):
    return layer(*((d, .4*wheel) for d in (0, .13) for wheel in (hit(rng, 128, .7, .26, .7), joint(rng, 1))))


def warning(rng, length):
    return layer(*((d, hit(rng, f, g, .42)) for d in (0, .37, .74) for f, g in ((938, .5), (1876, .09))))


def ticket(rng, length):
    return layer((0, hit(rng, 988, .5, .2)), (.1, hit(rng, 1319, .5, .2)))


def stone(rng, length):
    """Granite on pebbled ice: a low growl that slows, with a wandering ring."""
    t = seconds(length)
    u = t/length
    speed = 1-.72*u**1.6
    growl = hiss(rng, 90+130*speed, 110)*.3
    grain = noise(rng, len(t), [500, 2300])*(.6+.4*np.sin(TAU*np.cumsum(9+22*speed)/RATE))*.1
    ring = .1*np.sin(TAU*np.cumsum(410+90*speed+7*np.sin(TAU*1.7*t))/RATE)
    pan = -.75+1.35*u
    y = (growl+grain*speed+ring*speed)*np.minimum(1, t/.09)*np.minimum(1, (length-t)/.12)
    return y[:, None]*np.sqrt(np.stack([1-pan, 1+pan], 1))


def broom(rng, length):
    """One pair of strokes, out and back, inside a beat."""
    def stroke(level, start, end):
        t = seconds(length*.44)
        u = t/t[-1]
        return hiss(rng, start*(end/start)**u, 2600)*np.sin(np.pi*u**.6)**1.5*level
    return layer((0, stroke(.32, 2300, 4300)), (length/2, stroke(.24, 4100, 2500)))


def clack(rng, length):
    """Stone meets stone."""
    y = layer((0, hit(rng, 640, .55, .16)), (0, hit(rng, 1510, .4, .11)), (0, hit(rng, 2890, .25, .07)),
              (0, hit(rng, 1700, .4, .03, .8)), (0, hit(rng, 170, .5, .2, end=90)))
    return layer((0, y), (.21, .3*y), (.3, .14*y))


def relay(rng, length):
    """A street lamp's relay and the lamp's first flicker."""
    t = seconds(.32)
    buzz = np.sin(TAU*100*t)*np.sin(TAU*2400*t)*np.exp(-t/.06)*(np.sin(TAU*17*t) > -.2)
    return layer((0, points(rng, .8)), (.02, .14*buzz*np.minimum(1, t*800)))


def rain(rng, length):
    t = seconds(length)
    y = np.stack([noise(rng, len(t), [1900, 9500])*.085 for _ in 'LR'], 1)
    for _ in range(round(length*34)):
        i = rng.integers(0, len(t)-4000)
        drop = hit(rng, rng.uniform(1700, 5200), rng.uniform(.05, .32), .05, 3.2)
        pan = rng.uniform(-.9, .9)
        y[i:i+len(drop)] += drop[:, None]*np.sqrt([1-pan, 1+pan])
    return y*(np.minimum(1, t/1.2)*np.minimum(1, (length-t)/.8))[:, None]


def car(rng, length):
    """A wet car goes by."""
    t = seconds(length)
    u = t/length
    near = 1/(1+((u-.5)*7)**2)
    y = (.26*noise(rng, len(t), [120, 700]) + .22*hiss(rng, 3900-1500*u, 3200))*near*np.sin(np.pi*u)
    pan = np.tanh((u-.5)*7)*.9
    return y[:, None]*np.sqrt(np.stack([1-pan, 1+pan], 1))


def gust(rng, length):
    """One season blows in over another."""
    t = seconds(length)
    u = t/length
    y = np.stack([hiss(rng, 500+1500*np.sin(np.pi*u)+250*np.sin(TAU*(1.1*t+c)), 800) for c in (0, .3)], 1)*.3
    ice = sum(np.sin(TAU*f*t+rng.random()*6)*np.maximum(0, np.sin(TAU*r*t+rng.random()*6))**14
              for f, r in ((3322, 5.1), (4186, 6.3), (4978, 7.7), (5588, 4.4)))*.05
    return (y+ice[:, None])*(np.sin(np.pi*u)**1.4)[:, None]


def launch(rng, length):
    """The game's launch: a sprung thud, then straight up."""
    return layer((0, hit(rng, 95, .8, .5, end=340)), (0, hit(rng, 190, .35, .6, end=720)),
                 (0, hit(rng, 900, .4, .8, .7, 300, .05)), (.03, hit(rng, 230, .4, .4, end=900)))


def whistle(rng, length):
    """Up, a moment to consider the ticket price, and all the way down."""
    t = seconds(length)
    u = t/length
    bend = np.interp(u, [0, .2, .34, 1], [0, .92, 1, 1])
    f = np.where(u < .34, 700*(2450/700)**np.sin(np.pi/2*bend), 2450*(330/2450)**(np.clip((u-.34)/.66, 0, 1)**1.35))
    f = f*(1+.012*np.sin(TAU*(6+7*u)*t))
    y = np.sin(TAU*np.cumsum(f)/RATE)+.05*noise(rng, len(t), [1500, 5000])
    y *= np.minimum(1, t/.05)*np.minimum(1, (length-t)/.015)*(.42+.4*u)
    pan = -.55+1.1*u
    return y[:, None]*np.sqrt(np.stack([1-pan, 1+pan], 1))


def landing(rng, length):
    """The game's thump into a snowbank, with a few dignified coins."""
    coins = [(.24+.07*i+rng.uniform(0, .03), hit(rng, f, .13, .16)) for i, f in enumerate((3520, 4186, 3729, 4699, 3951))]
    return layer((0, hit(rng, 90, .9, .34, end=42)), (0, hit(rng, 1100, .5, .4, .5, 420)), *coins)


EFFECTS = {f.__name__: f for f in (
    pantograph, hum, contact, spark, breaker, riser, whoosh, impact, doors, tram_bell, double_bell, last_bell, run,
    block, tunnel, metro_joint, warning, ticket, stone, broom, clack, relay, rain, car, gust, launch, whistle, landing)}
