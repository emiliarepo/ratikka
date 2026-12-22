"""Ways of playing that several songs share."""
import players as p


def squeeze(rng, key, hold, v, origin=None):
    """The melody accordion, with a short finger slide into long slurred notes."""
    slide = 0 if origin is None or abs(origin-key) > 5 or hold < .5 else p.np.sign(origin-key)*.5
    return p.musette(rng, key, hold, v, 'swell' if hold > .45 else 'even', slide)


def stab(rng, key, hold, v):
    """The accordion's left hand."""
    return p.accordion(rng, key, hold, v, 'stab', (0,))


def section(name, attack=.09, release=.24):
    """Bowed players who slur, with a little of the previous note's pitch left in the slide."""
    def bow(rng, key, hold, v, origin=None):
        slur = origin is not None
        glide = None
        if slur and 0 < abs(origin-key) <= 5:
            glide = lambda t: (origin-key)*.55*p.np.exp(-t/.035)
        return p.sample(rng, name, key, hold+.05, v, bend=glide, skip=.12 if slur else 0, release=release, attack=.05 if slur else attack)
    return bow


def finger(release=.09, name='bass'):
    """Plucked double bass, or the upright piano when named."""
    return lambda rng, key, hold, v: p.sample(rng, name, key, hold, v, release=release)


ORDER = [0, 1, 2, 3, 4, 1, 2, 5, 0, 1, 2, 3, 6, 5, 4, 7]


def sequence(song, part, bar, notes, cut, progress=0., thin=1, octave=False):
    """One bar of the Metro sequencer: eight written notes in a fixed order of sixteenths.

    thin keeps every second or fourth step. The filter wanders slowly and opens with progress.
    """
    for i, j in enumerate(ORDER):
        if thin == 2 and i % 4 in (1, 3) or thin == 4 and i % 4:
            continue
        beat = (bar-1)*4+i/4
        if not part.inside(beat):
            continue
        k = p.studio.pitch(notes[j])
        v = (.82, .5, .66, .56)[i % 4]*(1.12 if i in (0, 6, 12) else 1)*part.rng.uniform(.94, 1.05)
        at = part.moment(beat)
        open_ = cut*(1+.55*progress+.25*p.np.sin(beat*.7))
        if not song.silent:
            part.put(at, p.pluck(part.rng, k, .11+.05*(i % 4 == 0), v, open_, .5*p.np.sin(beat*1.1)))
            if octave and i % 4 == 2:
                part.put(at, p.pluck(part.rng, k+12, .09, v*.55, open_*1.4, -.6))
        song.log.append((part.name, at-song.origin, .12, k, beat, at-song.seconds(beat)))
