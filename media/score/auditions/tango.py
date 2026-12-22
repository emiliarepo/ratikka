"""1. Finnish tango on rails: Vaihto Hakaniemessä. D minor, 4/4."""
import players as p
from desk import Song, beside

TITLE = 'Vaihto Hakaniemessä'

# Three themes were written on the ratikka motif (up a fourth, up a step, down). All are eight bars.
CANDIDATES = {
    # Chosen. The B flat leans on the D minor chord and falls a semitone into every second bar, so each phrase
    # sighs. Its answer turns the motif over a leading note, and bars 5 to 8 climb by sequence to a half close.
    'sigh': '''A4:.5 D5:1 E5:.5 Bb4:2> | A4:3 A4:1 | A4:.5 E5:1 F5:.5 C#5:2> | D5:3 r:.5 D5:.5 |
               D5:.5 F#5:1 G5:.5 Eb5:2> | D5:1.5 C5:.5 Bb4:1 G4:1 | Bb4:1.5 A4:.5 G4:1 Bb4:1 | A4:3 r:1''',
    # Rejected: a descending scale that every tango has, and the motif is hidden in the middle of the bar.
    'stairs': '''F5:1.5 E5:.5 D5:1 C5:1 | Bb4:3 A4:1 | A4:1 D5:1 E5:1 Bb4:1 | A4:4 |
                 G5:1.5 F5:.5 E5:1 D5:1 | C#5:3 Bb4:1 | A4:1 C#5:1 E5:1 G5:1 | F5:4''',
    # Rejected: the arpeggios suit fingers better than a voice, and the range of a twelfth is hard to hum.
    'lamp': '''D4:.5 A4:.5 D5:1 E5:1 Bb4:1 | A4:2 F4:2 | G4:.5 Bb4:.5 E5:1 G5:1 C#5:1 | D5:4 |
               Bb4:.5 D5:.5 G5:1 A5:1 Eb5:1 | D5:2 Bb4:2 | E5:.5 G4:.5 Bb4:1 C#5:1 G4:1 | A4:4''',
}

A1 = CANDIDATES['sigh']
A2 = '''A4:.5 D5:1 E5:.5 Bb4:2> | A4:2 A4:.5 Bb4:.5 C5:.5 C#5:.5 | D5:1.5 G5:.5 Bb5:2> | A5:2.5 G5:.5 F5:.5 E5:.5 |
        G5:1 F5:.5 E5:.5 D5:1 Bb4:1 | A4:.5 C#5:.5 E5:1 G5:1 F5:.5 E5:.5 | F5:1 D5:3 | r:4'''
A2_RETURN = A2.replace('F5:1 D5:3 | r:4', 'F5:1.5 E5:.5 D5:1 C#5:1 | D5:3 r:1')
B = '''C5:1.5 A4:.5 C5:1 F5:1 | A5:3 G5:1 | F5:1.5 D5:.5 Bb4:1 D5:1 | E5:3 r:1 |
       C5:1.5 A4:.5 C5:1 F5:1 | A5:2 G5:1 E5:1 | F5:1.5 E5:.5 D5:1 C5:1 | B4:1 D5:1 C5:2 |
       D5:1.5 C5:.5 D5:1 Bb5:1> | A5:2 F5:1 C5:1 | Bb4:1.5 D5:.5 F5:1 A5:1> | G5:3 E5:1 |
       F5:2 E5:1 Eb5:1 | D5:2 Bb4:1 G4:1 | Bb4:1.5 G4:.5 E4:1 G4:1 | A4:3 r:1'''

# (bass root, bass fifth, chord for the left hand). Two chords in a bar are joined by /.
CHORDS = {
    'Dm': ('D2', 'A2', 'F3+A3+D4'), 'A7': ('A1', 'E2', 'G3+C#4+E4'), 'D7': ('D2', 'A2', 'F#3+C4+Eb4'), 'Gm': ('G1', 'D2', 'G3+Bb3+D4'),
    'Em': ('E2', 'Bb2', 'G3+Bb3+D4'), 'F': ('F1', 'C2', 'F3+A3+C4'), 'Gm7': ('G1', 'D2', 'F3+Bb3+D4'), 'C7': ('C2', 'G2', 'E3+Bb3+C4'),
    'G7': ('G1', 'D2', 'F3+B3+D4'), 'Bb': ('Bb1', 'F2', 'F3+Bb3+D4'), 'FA': ('A1', 'F2', 'F3+A3+C4'), 'E7': ('E2', 'B2', 'G#3+B3+D4')}
HEAD = 'Dm Dm A7 Dm D7 Gm Em A7'
TAIL = 'Dm Dm Gm Dm Gm A7 Dm A7'
BRIDGE = 'F F Gm7 C7 F A7 Dm G7/C7 Bb FA Gm7 C7 F Gm Em A7'
FORM = ['Dm', 'Gm', 'E7', 'A7'] + ' '.join([HEAD, TAIL, BRIDGE, HEAD, TAIL]).split() + ['Gm', 'Dm', 'E7/A7', 'Dm']

# String lines move by step and take the seventh down where they can.
VIOLAS = {5: 'F4:4 | F4:4 | E4:4 | F4:4 | F#4:4 | G4:4 | G4:4 | E4:4 | F4:4 | F4:4 | G4:4 | F4:4 | G4:4 | G4:4 | F4:4 | E4:3 r:1',
          21: 'A3+F4:4 | C4+F4:4 | Bb3+F4:4 | Bb3+E4:4 | A3+F4:4 | A3+E4:4 | A3+D4:4 | B3+D4:2 Bb3+E4:2 | Bb3+D4:4 | C4+F4:4 | Bb3+D4:4 | Bb3+E4:4 | A3+F4:4 | Bb3+D4:4 | Bb3+D4:4 | A3+C#4:3 r:1',
          37: 'A3+F4:4 | A3+F4:4 | G3+E4:4 | A3+F4:4 | C4+F#4:4 | Bb3+G4:4 | Bb3+E4:4 | G3+E4:4 | A3+F4:4 | A3+F4:4 | Bb3+D4:4 | A3+D4:4 | Bb3+D4:4 | G3+C#4:4 | A3+D4:4 | A3+D4:3 r:1'}
CELLOS = {5: 'D3:4 | D3:2 C3:2 | C#3:4 | D3:4 | C3:4 | Bb2:4 | Bb2:2 G2:2 | A2:4 | D3:4 | D3:2 C3:2 | Bb2:4 | A2:4 | G2:4 | A2:4 | D3:4 | A2:3 r:1',
          21: 'F2:4 | F3:2 E3:2 | D3:4 | C3:4 | F3:4 | C#3:4 | D3:4 | B2:2 C3:2 | Bb2:4 | A2:4 | G2:4 | C3:4 | F2:4 | G2:4 | Bb2:4 | A2:3 r:1',
          # In the last verse the cellos answer the tune in its long notes.
          37: 'r:2 F3:.5 E3:.5 D3:1 | r:1 F3:1 E3:1 D3:1 | r:2 G3:.5 F3:.5 E3:1 | r:1 A3:1 G3:1 F3:1 | r:2 C4:.5 Bb3:.5 A3:1 | Bb3:2 D3:2 | E3:2 G3:2 | r:1 E3:1 C#3:1 A2:1 |'
              'r:2 F3:.5 E3:.5 D3:1 | r:1 D3:1 E3:1 F3:1 | G3:4 | A3:3 A2:1 | Bb2:4 | A2:4 | D3:4 | D3:3 r:1'}
# Violins fill the holes in the first verse and sing the bridge.
FILLS = {6: 'r:1.5 F5:.5 E5:.5 D5:.5 C#5:.5 D5:.5 | r:4 | r:1 D5:.5 E5:.5 F5:1 r:1', 11: 'r:4 | r:1 C#5:.5 D5:.5 E5:.5 G5:.5 F5:.5 E5:.5',
         19: 'r:1.5 A4:.5 D5:.5 F5:.5 A5:1 | G5:.5 F5:.5 E5:.5 C#5:.5 Bb4:1 r:1'}
DESCANT = 'F5:4 | F5:2 D5:2 | C#5:2 E5:2 | F5:3 r:1 | A5:4 | G5:2 D5:2 | E5:2 G5:2 | E5:3 r:1 | F5:4 | F5:2 D5:2 | D5:2 G5:2 | F5:3 r:1 | D5:4 | E5:2 C#5:2 | A4:2 F5:2 | F5:3 r:1'


def play(window=None):
    song = Song(1951, 112, 4, 56, tempo=[(1, .9), (2, .97), (4, .93), (5, 1), (19, 1), (20.6, .93), (21, 1), (35.5, .99), (36.7, .84), (37, .97), (44, 1),
                                         (52, .97), (54, .9), (55.8, .62), (56, .9), (60, .9)], drift=.008, window=window)
    lead = song.part('accordion', db=-.6, ride=[(20, 0), (21, -2.5), (36, -2.5), (36.8, 0)], wet=.2, hp=140, bells=[(560, -2.5, 1.2), (2900, -3, 1.5)], lean=.012, loose=.009)
    left = song.part('left hand', db=.5, pan=-.32, wet=.15, hp=150, bells=[(420, -2, 1)])
    piano = song.part('piano', db=-11, pan=.3, wet=.16, hp=110, bells=[(300, -2.5, 1.2)])
    bass = song.part('bass', db=-2.4, wet=.08, hp=38, press=2, lean=.004)
    violins = song.part('violins', db=2.5, lp=8000, ride=[(20.8, 0), (21, 4), (36, 4), (37, 0)], pan=-.28, wet=.36, hp=190, bells=[(3000, -6, 1.8)], lean=.01, loose=.01)
    violas = song.part('violas', db=-4.5, pan=.22, wet=.36, hp=150, loose=.012)
    cellos = song.part('cellos', db=.5, pan=.34, wet=.3, hp=70, loose=.012)
    solo = song.part('violin', db=-1, pan=.16, wet=.4, hp=200, lp=8000, bells=[(3200, -5, 1.5)], lean=.014, loose=.012)
    drums = song.part('drums', db=12, wet=.2, hp=60, pan=.08)

    def squeeze(rng, key, hold, v, origin=None):
        slide = 0 if origin is None or abs(origin-key) > 5 or hold < .5 else p.np.sign(origin-key)*.5
        return p.musette(rng, key, hold, v, 'swell' if hold > .45 else 'even', slide)

    def section(name, attack=.09, release=.24):
        def bow(rng, key, hold, v, origin=None):
            slur = origin is not None
            glide = None
            if slur and 0 < abs(origin-key) <= 5:
                glide = lambda t: (origin-key)*.55*p.np.exp(-t/.035)
            return p.sample(rng, name, key, hold+.05, v, bend=glide, skip=.12 if slur else 0, release=release, attack=.05 if slur else attack)
        return bow

    # Introduction: the call alone, answered by the strings, then the turn into the tempo.
    lead.line(1, 'A3:1 D4:1 E4:2 | Bb4:1.5 A4:.5 G4:1 F4:1 | E4:1 G#4:1 B4:1.5 D5:.5 | C#5:1 A4:.5 Bb4:.5 A4:.5 G4:.5 F4:.5 E4:.5', squeeze, (.5, .7, .82, .7), legato=True)
    # First verse on one accordion, close. The bridge belongs to the strings. The return has everybody.
    lead.line(5, A1+'|'+A2, squeeze, (.62, .7, .66, .82, .68), legato=True)
    lead.line(20, 'A4:.5 G4:.5 F4:.5 E4:.5 C5:.5 Bb4:.5 A4:.5 G4:.5', squeeze, (.55, .75))
    lead.line(21, 'r:4 | r:2 C5:.5 D5:.5 C5:.5 Bb4:.5 | r:4 | r:1 G4:.5 Bb4:.5 C5:.5 E5:.5 D5:.5 C5:.5 | r:4 | r:4 | r:4 | r:2 E5:.5 D5:.5 C5:.5 Bb4:.5 |'
                  'r:4 | r:2.5 C5:.5 D5:.5 Eb5:.5 | r:4 | r:1 E5:.5 F5:.5 G5:.5 F5:.5 E5:.5 D5:.5 | r:4 | r:4 | r:4 | r:1 A4:.33 Bb4:.34 A4:.33 G#4:.5 A4:.5 Bb4:.5 C#5:.5',
              squeeze, (.55, .62, .72), legato=True)
    lead.line(37, A1+'|'+A2_RETURN, squeeze, (.76, .82, .78, .96, .84), legato=True)
    lead.line(45, 'A5:.5 D6:1 E6:.5 Bb5:2 | A5:3 r:1', squeeze, (.5, .55), legato=True)  # A second reed stop an octave up.
    lead.line(53, "r:1 D5:.5 G5:.5 Bb5:2> | A5:2 F5:1 D5:1 | E5:1 D5:1 C#5:1 Bb4:.5 A4:.5 | D4+F4+A4+D5:1' r:3", squeeze, (.78, .8, .6, .5), legato=True)

    violins.line(21, B, section('violins'), (.66, .78, .74, .9, .72), legato=True)
    violins.line(29, 'D4:1.5 C4:.5 D4:1 Bb4:1> | A4:2 F4:1 C4:1 | Bb3:1.5 D4:.5 F4:1 A4:1> | G4:3 E4:1', section('violins'), (.5, .6), legato=True)
    for bar, text in FILLS.items():
        violins.line(bar, text, section('violins'), (.46, .56, .46), legato=True)
    violins.line(37, DESCANT, section('violins'), (.55, .62, .6, .74, .6), legato=True)
    violins.line(53, "G5:4 | F5:4 | E5:2 C#5:2 | r:4", section('violins'), (.66, .5), legato=True)
    for part, table, name in ((violas, VIOLAS, 'violas'), (cellos, CELLOS, 'cellos')):
        for bar, text in table.items():
            part.line(bar, text, section(name, .13), (.5, .58, .54) if bar == 5 else (.58, .72, .6), legato=True)
        part.line(1, 'r:4 | G3:4 | G#3:4 | A3:3 r:1' if name == 'violas' else 'D3:4 | G2:4 | E2:4 | A2:3 r:1', section(name, .3), (.35, .6), legato=True)
        part.line(53, "Bb3+D4:4 | A3+D4:4 | G#3+D4:2 G3+C#4:2 | r:4" if name == 'violas' else 'G2:4 | A2:4 | E3:2 A2:2 | r:4', section(name), (.66, .5), legato=True)

    # A lone violin takes the tune's upper sixth at the end of the bridge and shadows the last verse.
    solo.line(33, 'A5:2 G5:1 F5:1 | G5:2 D5:1 Bb4:1 | D5:1.5 Bb4:.5 G4:1 Bb4:1 | C#5:3 r:1', section('violin', .06, .16), (.55, .7, .5), legato=True)

    # Rhythm section. The Finnish tango bass is long-short-short with the push on the second half of beat two.
    for i, symbol in enumerate(FORM):
        bar = i+1
        if bar < 5 or bar == 56:
            continue
        soft, busy = bar < 13, bar >= 37 and bar < 53
        (a, fifth, first), (b, other, second) = (CHORDS[s] for s in (symbol.split('/')*2)[:2])
        if '/' in symbol:
            text = f"{a}:1.5 {a}:.5' {b}:1 {b}:1"
        elif bar % 4 == 0:
            following = CHORDS[FORM[min(i+1, len(FORM)-1)].split('/')[0]][0]
            text = f"{a}:1.5 {fifth}:.5' {a}:1 {beside(following, -1)}:1"
        else:
            text = f"{a}:1.5 {fifth}:.5' {a if bar % 2 else fifth}:1 {fifth}:1"
        bass.line(bar, text, lambda rng, key, hold, v: p.sample(rng, 'bass', key, hold, v, release=.09), (.74, .7) if soft else (.84, .8), touch=.8)
        stab = f"r:1 {first}:.5' {first}:.5' r:.5 {second}:.5' {second}:1'" if bar % 2 else f"r:1 {first}:1' r:.5 {second}:.5' {second}:.5' {second}:.5'"
        left.line(bar, stab, lambda rng, k, hold, v: p.accordion(rng, k, hold, v, 'stab', (0,)), (.5, .56) if soft else (.62, .68))
        if bar >= 13:
            root = up(a)
            piano.line(bar, f"{root}+{up(root)}:1' {second}:1' {root}:.5' r:.5 {second}:1'", lambda rng, k, hold, v: p.sample(rng, 'piano', k, hold, v, release=.07),
                       (.52, .58) if not busy else (.68, .72), touch=.7)
        if bar >= 13:
            roll = '..2...3...2.4353' if bar % 4 == 0 else '....3..2....4.2.' if bar % 2 else '....3..2..2.4..3'
            drums.rows(bar, f'tap: {roll}\nfelt: {"6.....3.5...3..." if busy else "5.......4......."}', dict(
                tap=lambda rng, v: p.brush(rng, v)*1.3, felt=lambda rng, v: p.felt(rng, v)*.22))
        if busy and bar % 4 == 1:
            drums.rows(bar, 'cymbal: 4...', dict(cymbal=lambda rng, v: p.hit(rng, 'ride', 'hit_mp1', v, 2.2)*.05))
    bass.line(1, 'D2:4 | G1:4 | E2:4 | A1:3 r:1', lambda rng, key, hold, v: p.sample(rng, 'bass', key, hold, v, release=.3), (.5, .6))
    # The ending every Finn can clap: dominant, tonic, and after it one bell for the closing doors.
    piano.line(56, "D2+D3+F3+A3+D4:1' r:3", lambda rng, k, hold, v: p.sample(rng, 'piano', k, hold, v, release=.1), (.8, .8))
    bass.line(56, "D2:1' r:3", lambda rng, key, hold, v: p.sample(rng, 'bass', key, hold+.1, v, release=.12), (.9, .9))
    drums.rows(56, 'bell: ..5.', dict(bell=lambda rng, v: p.chime(rng, 81, v, .8)*.12))
    return song, dict(hall=(51, 1.9, 1., 4600), wetness=.62, tone=[(290, -2.5, 1.6), (8500, 2.5, 1.8)],
                      ride=[(1, 0), (5, -1), (13, 0), (20, 0), (21, -1.5), (29, -1.5), (33, -1), (36, -2.5), (37, 1.5), (45, 2), (52, 2), (54, 0), (55.8, -2), (56, 1)])


def up(name):
    return name[:-1]+str(int(name[-1])+1)
