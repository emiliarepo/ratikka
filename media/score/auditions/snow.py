"""5. Kantele and snow: Lunta vaihteessa. D major leaning on B minor, 5/4 as in the old rune songs."""
import players as p
from desk import Song

TITLE = 'Lunta vaihteessa'

CANDIDATES = {
    # Chosen. Four quick notes and two long ones to most bars, so it walks like a rune song without quoting one.
    # The motif opens it, five notes of the scale carry most of it, and bar 6 is the only climb.
    'path': '''A4:.5 D5:.5 E5:.5 D5:.5 B4:1 A4:2 | A4:.5 D5:.5 E5:.5 F#5:.5 E5:1 D5:2 | F#5:.5 G5:.5 F#5:.5 E5:.5 D5:1 B4:2 | A4:.5 B4:.5 D5:.5 B4:.5 F#4:3 |
               A4:.5 D5:.5 E5:.5 D5:.5 B4:1 D5:2 | A4:.5 D5:.5 E5:.5 F#5:.5 A5:1.5 G5:.5 F#5:1 | G5:.5 F#5:.5 E5:.5 D5:.5 B4:1 E5:2 | B4:1 A4:.5 B4:.5 C#5:1 D5:2''',
    # Rejected: in three it turns into a waltz, and a waltz in snow is a film we have all seen.
    'waltz': '''A4:2 D5:1 E5:2 | B4:4 A4:1 | F#5:2 E5:1 D5:2 | B4:5 | A4:2 D5:1 E5:2 | G5:4 F#5:1 | E5:2 D5:1 B4:2 | D5:5''',
    # Rejected: lovely as harmony, but without a rhythm of its own nobody hums it.
    'breath': '''A4:5 | D5:3 E5:2 | B4:5 | A4:5 | D5:3 F#5:2 | E5:5 | D5:3 B4:2 | A4:5''',
}
PATH = CANDIDATES['path']
PATH2 = PATH.replace('G5:.5 F#5:.5 E5:.5 D5:.5 B4:1 E5:2 | B4:1 A4:.5 B4:.5 C#5:1 D5:2', 'B5:.5 A5:.5 F#5:.5 E5:.5 D5:1 E5:2 | D5:.5 E5:.5 D5:.5 B4:.5 A4:1 D5:2')
# The middle belongs to a lone violin over harmonium.
FAR = '''F#5:3 E5:1 D5:1 | B4:3 D5:2 | G5:3 F#5:1 E5:1 | C#5:3 A4:2 | D5:2 E5:1 F#5:2 | G5:1.5 F#5:.5 E5:1 C#5:2'''

A = 'D Bm G D Bm D Em A/D'
FORM = ('D Bm ' + A + ' Bm G Em F#m G A ' + A.replace('Em A/D', 'G A/D') + ' Bm G D D').split()
# Low string and thumb pattern for each chord: root, fifth, tenth, and the open D the instrument never stops ringing.
THUMB = {'D': 'D3 A3 F#4 D4', 'Bm': 'B2 F#3 D4 A3', 'G': 'G2 D3 B3 D4', 'Em': 'E3 B3 G4 D4', 'A': 'A2 E3 C#4 E4', 'F#m': 'F#3 C#4 A4 E4'}
REEDS = {'D': 'D3+A3+F#4', 'Bm': 'B2+F#3+D4', 'G': 'G2+D3+B3', 'Em': 'E3+B3+G3', 'A': 'A2+E3+C#4', 'F#m': 'F#2+C#3+A3'}
LOW = {'D': 'D2', 'Bm': 'B2', 'G': 'G2', 'Em': 'E2', 'A': 'A2', 'F#m': 'F#2'}


def play(window=None):
    song = Song(1835, 74, 5, 28, tempo=[(1, .9), (3, .97), (10.6, .97), (11, .93), (13, .96), (16.6, .9), (17, 1), (23, 1), (24.6, .92), (26, .9), (28, .74), (32, .7)], drift=.014, window=window)
    lead = song.part('kantele', db=0, wet=.3, hp=130, lean=.01, loose=.011, bells=[(2700, -1.5, 1.2)])
    under = song.part('kantele left', db=-5.5, pan=-.25, wet=.3, hp=75, loose=.012, bells=[(210, -2, 1)])
    violin = song.part('violin', db=5, pan=.2, wet=.5, hp=190, loose=.014, lean=.02, bells=[(3100, -3, 1.1)], lp=8500)
    reeds = song.part('harmonium', db=-3.5, pan=.1, wet=.3, hp=90, loose=.015)
    violas = song.part('violas', db=-3, pan=-.35, wet=.45, hp=140, loose=.015)
    cellos = song.part('cellos', db=-1, pan=.25, wet=.4, hp=60, loose=.015)
    bells = song.part('bells', db=2, pan=.35, wet=.5, hp=300, loose=.012)
    walk = song.part('feet', db=12, wet=.35, hp=40, loose=.008)
    pluck = lambda rng, k, hold, v: p.kantele(rng, k, hold, v)

    lead.line(1, 'r:1 A4:1 D5:1 E5:2 | B4:2 A4:3', pluck, (.4, .5), touch=1)
    lead.line(3, PATH, pluck, (.56, .68, .58, .74, .54), touch=1)
    # During the violin's verse the kantele only marks the ends of its phrases.
    lead.line(11, 'r:3.5 A4:.5 B4:.5 D5:.5 | r:3 F#5:.5 E5:.5 D5:1 | r:3.5 B4:.5 D5:.5 E5:.5 | r:3 E5:.5 C#5:.5 A4:1 | r:4 A4:.5 B4:.5 | r:3 E5:.5 A5:.5 E5:1', pluck, (.42, .5), touch=1)
    lead.line(17, PATH2, pluck, (.68, .78, .7, .9, .64), touch=1)
    lead.line(17, 'r:2 D4:1 F#4:2 | r:2 B4:1 F#4:2 | r:2 B4:1 G4:2 | r:2 F#4:1 D4:2 | r:2 F#4:1 F#4:2 | r:2 D5:1 A4:2 | r:2 B4:1 B4:2 | r:2 F#4:1 F#4:2', pluck, (.42, .5, .4), touch=1)
    lead.line(25, 'A4:.5 D5:.5 E5:.5 D5:.5 B4:1 A4:2 | A4:.5 D5:.5 E5:.5 D5:.5 B4:3 | r:1 A4:1 D5:1 E5:2 | A4+D5+F#5:5', pluck, (.56, .44, .4), touch=1, spread=.05)
    bow = lambda rng, k, hold, v, origin=None: p.sample(rng, 'violin', k, hold+.06, v, bend=None if origin is None or abs(origin-k) > 4 else (lambda t: (origin-k)*.5*p.np.exp(-t/.05)),
                                                         skip=.12 if origin is not None else 0, release=.2, attack=.09 if origin is not None else .16)
    violin.line(11, FAR, bow, (.42, .58, .52, .7, .5), legato=True)
    violin.line(19, 'B4:5 | A4:3 F#4:2 | D5:5 | F#5:3 A5:2 | G5:3 E5:2 | E5:3 D5:2', bow, (.34, .5, .38), legato=True)

    slow = lambda name, rise: (lambda rng, k, hold, v, origin=None: p.sample(rng, name, k, hold+.1, v, release=.45, attack=rise))
    reeds.line(11, ' | '.join(f'{REEDS[c]}:5' for c in FORM[10:16]), p.harmonium, (.5, .62, .5), touch=1.01)
    reeds.line(21, ' | '.join(f'{REEDS[c]}:5' if '/' not in c else f'{REEDS["A"]}:3 {REEDS["D"]}:2' for c in FORM[20:28]), p.harmonium, (.46, .56, .4), touch=1.01)
    violas.line(7, 'F#4:5 | F#4:5 | G4:5 | E4:3 F#4:2 | F#4:5 | G4:5 | G4:5 | E4:5 | D4:5 | E4:5 | F#4:5 | F#4:5 | G4:5 | F#4:5 | F#4:5 | A4:5 | B4:5 | A4:3 F#4:2 | F#4:5 | G4:5 | F#4:5 | F#4:5',
                slow('violas', .5), (.35, .5, .4, .55, .3), legato=True)
    cellos.line(5, ' | '.join(f'{LOW[c]}:5' if '/' not in c else 'A2:3 D2:2' for c in FORM[4:28]), slow('cellos', .6), (.35, .55, .5, .66, .36), legato=True)

    rng = p.np.random.default_rng(5)
    for i, symbol in enumerate(FORM):
        bar = i+1
        first, second = (symbol.split('/')*2)[:2]
        a, b, c, d = THUMB[first].split()
        e = THUMB[second].split()
        if bar == 28:
            under.line(28, 'D3+A3+D4:5', pluck, (.5, .5), touch=1, spread=.07)
        elif 11 <= bar < 17:
            # Rolling broken chords while the violin sings.
            under.line(bar, f'{a}:.5 {b}:.5 {d}:.5 {c}:.5 {b}:.5 {d}:.5 {a}:.5 {b}:.5 {c}:.5 {d}:.5', pluck, (.42, .46), touch=1)
        elif bar >= 3:
            text = [f'{a}:1 {b}:.5 {d}:.5 {c}:1 {e[0]}:1 {e[1]}:.5 {e[2]}:.5', f'{a}:1 {b}:1 {d}:.5 {b}:.5 {e[0]}:1 {e[2]}:1', f'{a}:1.5 {b}:.5 {c}:1 {e[0]}:1 {e[1]}:1'][rng.integers(3)]
            under.line(bar, text, pluck, (.5, .52) if bar < 17 else (.6, .62), touch=1)
        elif bar == 1:
            under.line(1, 'D3:3 A3:2 | B2:3 F#3:2', pluck, (.42, .4), touch=1)
        if bar in (3, 7, 17, 19, 21, 23, 25):
            bells.line(bar, {3: 'r:4 A5:1', 7: 'r:3 D6:1 A5:1', 17: 'r:3 D6:.5 E6:.5 A6:1', 19: 'r:3 B5:1 D6:1', 21: 'r:3 E6:.5 D6:.5 B5:1', 23: 'r:3 B5:.5 E6:.5 G6:1', 25: 'r:3 E6:1 B5:1'}[bar],
                       lambda rng, k, hold, v: p.sample(rng, 'glock', k, 2.4, v, 'soft', release=.7), (.4, .44), touch=1)
        if bar >= 17 and bar < 26:
            # Feet in snow: a skin drum far away and small harness bells on alternate bars.
            walk.rows(bar, 'drum: 6..3.' if bar % 2 else 'drum: 5.4.3', dict(drum=lambda rng, v: p.hit(rng, 'frame', 'HitMuted_v2|Hand', v, .9)*.22))
            if bar % 2:
                walk.rows(bar, 'harness: 3.2.32....', dict(harness=lambda rng, v: p.hit(rng, 'sleigh', 'Hit_rr|hit_2', v, .5)*.07))
    return song, dict(hall=(7, 3., 1.5, 4300), wetness=.62, drive=1.5, tone=[(560, -2.5, 1.7), (7500, 5, 2.2)])
