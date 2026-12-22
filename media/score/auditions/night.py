"""2. Night tram: Viimeinen vuoro ei odota. F major, slow swing."""
import players as p
from desk import Song, beside

TITLE = 'Viimeinen vuoro ei odota'

CANDIDATES = {
    # Chosen. The motif falls off the beat, lands on the sixth and hangs there. The second bar answers with the
    # flat ninth, and bar 5 begins the same way from another chord, so the ear knows where it is.
    'window': '''r:.5 C5:.5 F5:1 G5:1.5 D5:.5> | D5:2 r:.5 C5:.5 Eb5:.5 C5:.5 | Bb4:1.5 D5:.5 F5:2 | E5:1 D5:.5 A4:1.5 r:1 |
                 r:.5 C5:.5 E5:1 G5:1.5 E5:.5 | Eb5:1.5 D5:.5 C5:1 Bb4:1 | A4:1.5 Bb4:.5 D5:.5 C5:.5 A4:.5 G4:.5 | A4:2.5 r:1.5''',
    # Rejected: pretty, but the long notes fall on every downbeat and the tune cannot swing.
    'lullaby': '''C5:3 F5:1 | G5:2 D5:2 | F5:3 D5:1 | C5:4 | E5:3 G5:1 | Eb5:2 C5:2 | Bb4:3 A4:1 | F4:4''',
    # Rejected: a riff that wants a horn section, too busy to sit under announcements.
    'riff': '''C5:.5 F5:.5 G5:.5 D5:.5 r:.5 C5:.5 D5:.5 F5:.5 | Eb5:1 C5:.5 A4:.5 r:2 | Bb4:.5 D5:.5 F5:.5 A5:.5 r:.5 G5:.5 F5:.5 D5:.5 | E5:1 r:3 |
               C5:.5 F5:.5 G5:.5 D5:.5 r:.5 C5:.5 D5:.5 F5:.5 | Eb5:1 C5:.5 Ab4:.5 r:2 | Bb4:.5 A4:.5 G4:.5 F4:.5 G4:1 E4:1 | F4:4''',
}
A1 = CANDIDATES['window']
A2 = '''r:.5 C5:.5 F5:1 G5:1 A5:.5 D5:.5> | D5:1.5 r:.5 C5:.5 Eb5:.5 F#5:.5 A5:.5 | G5:1.5 F5:.5 D5:2 | E5:.5 F5:.5 E5:.5 D5:.5 A4:1 r:1 |
        r:.5 C5:.5 E5:1 G5:1.5 B5:.5 | Bb5:1.5 Ab5:.5 F5:1 Eb5:1 | D5:1.5 Bb4:.5 A4:.5 G4:.5 E4:.5 G4:.5 | F4:2.5 r:1.5'''
B = '''r:.5 F4:.5 Bb4:1 C5:1.5 G4:.5> | G4:1 F4:1 Db5:2 | r:.5 C5:.5 E5:1 G5:1.5 E5:.5 | F#5:1 Eb5:1 C5:2 |
       r:.5 A4:.5 D5:1 E5:1.5 B4:.5> | B4:1 D5:1 E5:2 | Bb4:1 D5:1 F5:1 A5:1 | G5:1.5 Db5:.5 Bb4:1 r:1'''
A3 = '''r:.5 C5:.5 F5:1 G5:1.5 D5:.5> | D5:1.5 C5:.5 Eb5:.5 D5:.5 C5:.5 A4:.5 | Bb4:1 D5:.5 F5:.5 A5:1.5 G5:.5 | E5:1 D5:.5 A4:1.5 r:1 |
        r:.5 C5:.5 E5:1 G5:1 C6:1> | Bb5:1 Ab5:.5 F5:.5 Eb5:1 C5:1 | A4:1 Bb4:.5 D5:.5 F5:1 E5:1 | D5:2.5 r:1.5'''
CODA = '''r:.5 C5:.5 F5:1 G5:1.5 D5:.5 | D5:2 C5:1 A4:1 | r:.5 F4:.5 Bb4:1 C5:1 G4:1 | A4:4'''

VOICE = {
    'F': 'A3+C4+D4+G4', 'D7': 'F#3+C4+Eb4+A4', 'Gm': 'F3+Bb3+D4', 'C13': 'Bb3+D4+E4+A4', 'Am': 'G3+B3+C4+E4', 'Ab7': 'F#3+Bb3+C4+F4',
    'F6': 'A3+D4+G4', 'Bb': 'A3+C4+D4+F4', 'Bbm': 'G3+Bb3+Db4+F4', 'Dm': 'F3+A3+C4+E4', 'G13': 'F3+A3+B3+E4', 'C7b9': 'Bb3+Db4+E4+A4'}
ROOT = {'F': 'F2 A2 C3', 'D7': 'D2 F#2 A2', 'Gm': 'G2 Bb2 D3', 'C13': 'C2 E2 G2', 'Am': 'A2 C3 E3', 'Ab7': 'Ab2 C3 Eb3', 'F6': 'F2 A2 D3',
        'Bb': 'Bb1 D2 F2', 'Bbm': 'Bb1 Db2 G2', 'Dm': 'D2 F2 A2', 'G13': 'G1 B1 D2', 'C7b9': 'C2 E2 Bb2'}
VERSE = 'F D7 Gm C13 Am Ab7 Gm/C13 '
FORM = ('F D7 Gm C7b9 ' + VERSE + 'F6/D7 ' + VERSE + 'F6 ' + 'Bb Bbm Am D7 Dm G13 Gm C7b9 ' + VERSE + 'F6/D7 ' + 'Bb Am/Ab7 Gm/C7b9 F').split()
COMPS = ("r:1.5 X:.5' r:1 X:1", "X:1.5 X:.5' r:2", "r:.5 X:1.5 r:.5 X:1.5", "r:1 X:1' r:.5 X:1.5", "X:2 r:.5 X:.5' r:1")


def play(window=None):
    song = Song(23, 84, 4, 40, tempo=[(1, .96), (5, 1), (36, 1), (37, .97), (39, .9), (40.2, .72), (44, .72)], swing=.3, drift=.006, window=window)
    lead = song.part('melody keys', db=.5, wet=.2, hp=120, lean=.022, loose=.009, bells=[(700, -1.5, 1.2)])
    comp = song.part('chords', db=-4, wet=.18, hp=140, lean=.01, loose=.008, bells=[(300, -2, 1.2)], width=1.2)
    vibes = song.part('vibes', db=-4, pan=.3, wet=.34, hp=170, lean=.02, loose=.01)
    bass = song.part('bass', db=0, wet=.07, hp=38, press=2.2, lean=-.003, loose=.006, bells=[(900, 2, 1.5)])
    drums = song.part('brushes', db=5, pan=-.12, wet=.16, hp=70, loose=.007)
    weather = song.part('rain', db=-9, wet=0, hp=200, ride=[(1, 6), (4, 5), (6, 0), (36, 0), (39, 5), (42, 7)])
    keys = lambda rng, k, hold, v: p.tine(rng, k, hold, v)
    mallet = lambda rng, k, hold, v: p.sample(rng, 'vibes', k, hold+.5, v, release=.35)

    lead.line(1, 'r:4 | r:4 | r:.5 C4:.5 F4:1 G4:1.5 D4:.5 | D4:2.5 r:1.5', keys, (.4, .5), touch=1.04)
    for bar, text, loud in ((5, A1, (.55, .68, .6, .7, .52)), (13, A2, (.6, .72, .62, .78, .5)), (29, A3, (.62, .76, .68, .84, .55)), (37, CODA, (.6, .5, .36))):
        lead.line(bar, text, keys, loud, touch=1.06)
    # Lower thirds and sixths thicken the last verse where the hand has time.
    lead.line(29, 'r:1 C5:1 D5:1.5 r:.5 | r:4 | r:2 F5:1.5 r:.5 | C5:1 r:3 | r:1 C5:1 E5:1 G5:1 | F5:1 r:3 | r:2 D5:1 C5:1 | A4:2.5 r:1.5', keys, (.42, .5, .4), touch=1.)
    vibes.line(21, B, mallet, (.62, .74, .7, .84, .6), touch=1.2)
    for bar, text in {3: 'r:4 | r:2.5 E5:.5 Db5:.5 Bb4:.5', 8: 'r:2.5 E5:.5 G5:.5 A5:.5', 12: 'r:2.5 F#5:.5 A5:.5 C6:.5', 16: 'r:2 A5:.5 G5:.5 E5:.5 D5:.5', 20: 'r:1.5 A4:.5 C5:.5 D5:.5 F5:1',
                      32: 'r:2 E5:.5 G5:.5 A5:.5 D6:.5', 36: 'r:2.5 A5:.5 F#5:.5 Eb5:.5', 38: 'r:2 C5:1 Eb5:1', 40: 'r:1 C5+E5:1 G5:2'}.items():
        vibes.line(bar, text, mallet, (.42, .5), touch=1.2)

    rng = p.np.random.default_rng(1932)
    last = None
    for i, symbol in enumerate(FORM):
        bar = i+1
        first, second = (symbol.split('/')*2)[:2]
        following = ROOT[FORM[min(i+1, 39)].split('/')[0]].split()[0]
        if bar >= 3:
            # In the intro and first verse the bass keeps to two notes a bar, then it walks.
            a, b, c = ROOT[first].split()
            r2, m2, f2 = ROOT[second].split()
            leading = beside(following, -1 if rng.random() < .6 else 1)
            if bar == 40:
                text = f'{a}:4'
            elif bar < 13 or bar >= 37:
                push = f'{leading}:.5' if rng.random() < .5 else 'r:.5'
                text = f"{a}:1.5 r:.5 {r2 if '/' in symbol else c}:1.5 {push}"
            elif '/' in symbol:
                text = f'{a}:1 {b}:1 {r2}:1 {leading}:1'
            else:
                middle = [(b, c), (c, b), (a, c)][rng.integers(3)]
                text = f'{a}:1 {middle[0]}:1 {middle[1]}:1 {leading}:1'
                if bar % 4 == 0:
                    text = f"{a}:1 {b}:.5 {a}:.5' {c}:1 {leading}:1"
            bass.line(bar, text, lambda rng, k, hold, v: p.sample(rng, 'bass', k, hold, v, release=.1), (.7, .74), touch=.96)
        choices = [j for j in range(len(COMPS)) if j != last]
        last = int(rng.choice(choices))
        pattern = COMPS[last] if bar not in (1, 40) else 'X:4'
        if '/' in symbol:
            pattern = "r:.5 X:1.5 r:.5 Y:1.5" if bar % 2 else "X:1.5 X:.5' Y:2"
        text = pattern.replace('X', VOICE[first]).replace('Y', VOICE[second])
        loud = (.4, .42) if bar < 21 else (.5, .5) if bar < 29 else (.46, .46)
        comp.line(bar, text, keys, loud, touch=1.)
        if bar >= 5 and bar < 40:
            # Two circles of the left hand a bar, taps on two and four, and a swung pattern that thins out at random.
            skip = ['3..2 5..3 3..2 5..3', '3... 5..2 3..3 5...', '3..2 5..2 3... 5..3', '3..3 5..2 3..2 5.23'][3 if bar % 8 == 4 else rng.integers(3)]
            tap = skip.replace(' ', '')
            # Quarter notes and swung eighths only: the last digit of each group is the skip note.
            grid = ''.join(g[0]+(g[3] if g[3] != '.' else '.') for g in (tap[j:j+4] for j in range(0, 16, 4)))
            drums.rows(bar, f'circle: 6.7.\ntap: {grid}', dict(circle=lambda rng, v: p.swirl(rng, 1.36, v), tap=lambda rng, v: p.brush(rng, v)))
            if bar >= 21:
                ride = ('5.43 5.43' if bar % 2 else '5.33 5.44').replace(' ', '')
                drums.rows(bar, f'ride: {ride}', dict(ride=lambda rng, v: p.hit(rng, 'ride', 'hit_stick_pp1|hit_stick_mp1', v, 1.6)*.09))
            if bar % 8 in (4, 5):
                drums.rows(bar, 'kick: 4..3....' if bar % 8 == 5 else 'kick: ....3..4', dict(kick=lambda rng, v: p.felt(rng, v)*.8))
    drums.rows(40, 'cymbal: 5...', dict(cymbal=lambda rng, v: p.hit(rng, 'ride', 'hit_mp1', v, 4.5)*.2))
    if weather.inside((song.window[0]-1)*4):
        weather.put(song.origin+.05, p.rain(weather.rng, song.length/p.RATE-.4) if not song.silent else 0)
    return song, dict(hall=(84, 1.5, .8, 4200), wetness=.6, drive=1.9, tone=[(560, -3, 1.7), (3000, 2, 2), (8000, 5, 2)],
                      ride=[(1, 0), (5, -2), (12, -1), (13, -.5), (20, 0), (21, -1.5), (28, 0), (29, 1), (35, 2), (37, 0), (40, -1.5)])
