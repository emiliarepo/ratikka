"""6. Accordion and twang guitar over a train beat: Haitari liukuportaissa. G minor, fast two.

The first version shared the Metro piece's sequencer, kick and key and was too close to it. This one has no synthesiser.
The accordion keeps the call whose last note sinks, and the rhythm is a drummer's idea of a train instead of a machine's.
"""
import players as p
from company import finger, section, squeeze
from desk import Song, beside

TITLE = 'Haitari liukuportaissa'

A = '''D5:1 G5:2 A5:1 | Eb5:3> D5:1 | D5:1 G5:2 Bb5:1 | A5:3 r:1 | G5:1 C6:2 Bb5:1 | Bb5:1 A5:1 G5:2 | F#5:1 A5:2 C6:1 | A5:3 r:1 |'''
A_END = '''D5:1 G5:2 A5:1 | Eb5:3> D5:1 | D5:1 G5:2 Bb5:1 | C6:3> A5:1 | Bb5:1 G5:2 Eb5:1 | C5:1 Eb5:1 G5:2 | F#5:1.5 A5:1.5 F#5:1 | G5:3 r:1'''
TWANG = '''Bb3:1 D4:1 F4:2 | A4:1.5 G4:1.5 F4:1 | G4:1 Bb4:1 D5:2 | Bb4:3 G4:1 | F4:1 Bb4:1 D5:2 | C5:1.5 A4:1.5 F4:1 | F#4:1 A4:1 C5:1 Eb5:1 | D5:3 r:1'''
RIFF = '''G3:.5 G3:.5 Bb3:.5 G3:.5 C4:.5 G3:.5 Bb3:.5 G3:.5 | G3:.5 G3:.5 Bb3:.5 G3:.5 D4:.5 C4:.5 Bb3:.5 A3:.5 | Eb3:.5 Eb3:.5 G3:.5 Eb3:.5 Bb3:.5 Eb3:.5 G3:.5 Eb3:.5 | F#3:.5 A3:.5 C4:.5 Eb4:.5 D4:1 r:1'''
FIRST, LAST, MIDDLE = 'Gm Cm Gm D7 Cm Gm D7 D7 ', 'Gm Cm Gm F Eb Cm D7 Gm ', 'Bb F Gm Eb Bb F D7 D7 '
FORM = ('Gm Gm Gm Gm Gm Gm Eb D7 '+FIRST+LAST+MIDDLE+LAST+'Gm Gm Eb D7 '+MIDDLE+FIRST+LAST+'Gm Gm Eb/D7 Gm').split()
CHORDS = {  # Bass root, bass fifth, guitar chop, string line.
    'Gm': ('G1', 'D2', 'G3+Bb3+D4', 'Bb4'), 'Cm': ('C2', 'G2', 'G3+C4+Eb4', 'C5'), 'D7': ('D2', 'A2', 'F#3+C4+D4', 'A4'), 'F': ('F1', 'C2', 'A3+C4+F4', 'A4'),
    'Eb': ('Eb2', 'Bb2', 'G3+Bb3+Eb4', 'G4'), 'Bb': ('Bb1', 'F2', 'F3+Bb3+D4', 'D5')}


def play(window=None):
    bars = len(FORM)
    song = Song(1963, 138, 4, bars, tempo=[(1, .97), (5, 1), (44, 1), (48, 1.02), (bars-2, 1.02), (bars-.3, .9), (bars+4, .9)], drift=.006, window=window)
    lead = song.part('accordion', db=.5, wet=.2, hp=150, bells=[(560, -2.5, 1.2), (2900, -3, 1.5)], lean=.006, loose=.007)
    twang = song.part('twang guitar', db=3, pan=-.2, wet=.42, hp=110, lp=5200, bells=[(2700, -2, 1.4)], lean=.004, loose=.007)
    chop = song.part('chop guitar', db=2, pan=.4, wet=.16, hp=200, loose=.005)
    bass = song.part('bass', db=0, wet=.06, hp=38, press=2.2, loose=.005)
    drums = song.part('drums', db=3, wet=.16, hp=45, loose=.004)
    strings = song.part('violins', db=-3, lp=7500, pan=.2, wet=.4, hp=220, bells=[(3000, -6, 1.8)], loose=.01)
    echo = 60/138*.75

    def string(rng, k, hold, v):
        """A picked string near the bridge with a tape echo three sixteenths later."""
        y = p.single(rng, k, hold+.12, v, -.7 if hold > .5 else 0)
        n = round(echo*p.RATE)
        out = p.np.zeros((len(y)+2*n, 2))
        for i, level in ((0, 1.), (1, .3), (2, .1)):
            out[i*n:i*n+len(y)] += y*level*((1, .6) if i % 2 else (.8, 1))
        return out

    twang.line(5, RIFF, string, (.66, .8), touch=.8)
    lead.line(9, A+A_END, squeeze, (.66, .76, .7, .86, .72), legato=True)
    twang.line(25, TWANG, string, (.78, .92, .8), touch=1.)
    lead.line(33, A_END, squeeze, (.76, .9, .74), legato=True)
    twang.line(41, RIFF, string, (.6, .82), touch=.8)
    twang.line(45, TWANG, string, (.86, .96, .88), touch=1.)
    lead.line(45, 'r:2 D5:1 F5:1 | r:2 C5:1 A4:1 | r:2 Bb4:1 D5:1 | r:2 Eb5:1 D5:1 | r:2 F5:1 D5:1 | r:2 A4:1 C5:1 | r:4 | r:2 F#5:1 A5:1', squeeze, (.5, .62), legato=True)
    lead.line(53, A+A_END, squeeze, (.82, .92, .84, 1., .88), legato=True)
    twang.line(53, 'r:4 | r:1 G4:.5 Eb4:.5 C4:1 r:1 | r:4 | r:1 F#4:.5 A4:.5 D5:1 r:1 | r:4 | r:1 G4:.5 Bb4:.5 D4:1 r:1 | r:4 | r:1 D4:.5 F#4:.5 A4:1 C5:1 |'
                   'r:4 | r:1 G4:.5 Eb4:.5 C4:1 r:1 | r:4 | r:1 F4:.5 A4:.5 C5:1 r:1 | r:4 | r:1 G4:.5 Eb4:.5 C4:1 r:1 | r:4 | r:1 G4:.5 Bb4:.5 D5:1 r:1', string, (.62, .74), touch=.9)
    lead.line(69, "D5:1 G5:2 A5:1 | Eb5:3> D5:1 | Bb4:1 G4:1 F#4:1 A4:1 | G4+Bb4+D5+G5:.5' r:3.5", squeeze, (.86, .8), legato=True)
    twang.line(72, 'G3:.5 r:3.5', string, (.9, .9))

    kit = dict(kick=lambda rng, v: p.thump(rng, v)*.9, brush=lambda rng, v: p.brush(rng, v, .012)*2.6, snare=lambda rng, v: p.pad(p.band.snare(rng, .7*v))*.3,
               joint=lambda rng, v: p.joint(rng, v)*1.3, tom=lambda rng, v: p.pad(p.band.tom(rng, 50-int(v*9), v))*.4)
    for i, symbol in enumerate(FORM):
        bar = i+1
        first, second = (symbol.split('/')*2)[:2]
        root, fifth, chord, line = CHORDS[first]
        following = CHORDS[FORM[min(i+1, bars-1)].split('/')[0]][0]
        final, stop, full = bar == bars, 41 <= bar < 45, bar >= 53
        if final:
            bass.line(bar, "G1:.6 r:3.4", finger(.12), (.9, .9))
            chop.line(bar, f"{chord}:.5' r:3.5", p.clean, (.8, .8), whole=True)
            drums.rows(bar, 'kick: 9...............\nsnare: 7...............', kit)
            continue
        if bar >= 5:
            if '/' in symbol:
                text = f'{root}:1 {fifth}:1 {CHORDS[second][0]}:1 {CHORDS[second][1]}:1'
            elif stop:
                text = f'{root}:3 {fifth}:1'
            elif bar % 4 == 0:
                text = f'{root}:1 r:1 {fifth}:1 {beside(following, -1)}:1'
            else:
                text = f'{root}:1 r:1 {fifth}:1 r:1' if bar % 2 else f'{root}:1 r:1 {fifth}:1 {fifth}:.5 {root}:.5'
            bass.line(bar, text, finger(.08), (.8, .84), touch=.86)
        if bar >= 9 and not stop:
            # Boom from the bass, chick from the guitar.
            chop.line(bar, f"r:1 {chord}:.5' r:.5 r:1 {CHORDS[second][2]}:.5' {CHORDS[second][2]}:.5'" if bar % 2 else f"r:1 {chord}:.5' r:1.5 {CHORDS[second][2]}:.5' r:.5", p.clean, (.62, .66) if not full else (.74, .78), whole=True)
        if 33 <= bar < 41 or full and bar < 69:
            strings.line(bar, f'{line}:4', section('violins', .12), (.55, .6) if bar < 41 else (.66, .72), legato=True)
        if stop:
            drums.rows(bar, ('joint: 7.5.....6.4.....', 'joint: 7.5...7.5...7.5.', 'joint: 7.5.7.5.7.5.7.5.', 'joint: 7.5.7.5.........\ntom: ........4.5.6677')[bar-41], kit)
        elif bar < 5:
            # The train comes in: wheels first, then the brushes that take over from them.
            drums.rows(bar, 'joint: 9.7.....8.6.....' if bar % 2 else 'joint: 9.7.....8.6...5.', kit)
            drums.rows(bar, 'brush: '+('1121112111211121', '2132213221322132', '2143214321432143', '32543254'+'45566778')[bar-1], kit)
        else:
            # The train beat: every sixteenth on the snare, leaning on the offbeats, with a plain two underneath.
            beat = ('3254325432543255', '3254325432553254')[bar % 2] if bar % 8 else '32543254' + '45566778'
            rows = f"brush: {beat}\nkick: {'7.......6.......' if bar % 2 else '7.......6.....4.'}"
            if bar >= 9:
                rows += '\nsnare: ....4.......5...'
            drums.rows(bar, rows, kit)
    return song, dict(hall=(63, 1.4, .8, 5200), wetness=.6, drive=1.9, tone=[(300, -2, 1.6), (8500, 2, 1.8)],
                      ride=[(1, 6), (4, 4), (5, 0), (9, -1), (25, 0), (33, .5), (41, -1), (45, .5), (53, 1.5), (69, 1.5), (72, 1)])
