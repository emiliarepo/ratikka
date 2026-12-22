"""6. The accordion rides the Metro sequencer: Haitari liukuportaissa. E minor, 4/4.

From the tango: the accordion, the strings, the sigh of a flattened last note. From the Metro: the sequencer, the
dotted steps, the rail joints and the build from station to station.
"""
import players as p
from company import section, sequence, squeeze, stab
from desk import Song, beside

TITLE = 'Haitari liukuportaissa'

A = '''B4:1.5 E5:1.5 F#5:1 | C5:3> B4:1 | B4:1.5 E5:1.5 G5:1 | F#5:1 E5:3 |
       E5:1.5 G5:1.5 A5:1 | C6:2> B5:1 A5:1 | F#5:1.5 A5:1.5 G5:.5 F#5:.5 | E5:3 r:1'''
B = '''r:1 E5:1 G5:1 E5:1 | D5:1.5 F#5:1.5 A5:1 | B5:3> A5:1 | G5:1.5 F#5:1.5 E5:1 |
       C5:1.5 E5:1.5 A5:1 | G5:1 F#5:1 D#5:2 | E5:2 G5:1 F#5:1 | D#5:1.5 C5:1.5 B4:1'''
COUNTER = 'G4:4 | E4:2 A4:2 | B4:4 | C5:2 A4:2 | C5:4 | E5:2 C5:2 | D#5:2 A4:2 | G4:3 r:1'
VERSE, BRIDGE = 'Em Am Em Am C Am B7 Em'.split(), 'C D G Em Am B7 Em B7'.split()
FORM = 'Em Em C C Am Am B7 B7'.split()+VERSE+VERSE+BRIDGE+'Em Am C B7'.split()+VERSE+VERSE+'Em Am Em Em'.split()
# Sequencer cell, left hand, string bed, bass root.
CHORDS = {
    'Em': ('B3 E4 F#4 B3 E4 G4 F#4 D4', 'G3+B3+E4', 'E3+B3', 'E1'), 'Am': ('A3 E4 A4 C4 E4 C5 A4 C4', 'A3+C4+E4', 'E3+C4', 'A1'),
    'C': ('B3 E4 G4 C4 E4 B4 G4 C4', 'G3+C4+E4', 'E3+C4', 'C2'), 'B7': ('B3 D#4 F#4 A3 D#4 A4 F#4 A3', 'A3+B3+D#4', 'D#3+A3', 'B1'),
    'D': ('A3 D4 F#4 A3 D4 A4 F#4 D4', 'A3+D4+F#4', 'F#3+A3', 'D2'), 'G': ('B3 D4 G4 B3 D4 B4 G4 D4', 'G3+B3+D4', 'D3+B3', 'G1')}


def play(window=None):
    song = Song(1115, 116, 4, len(FORM), tempo=[(1, 1), (len(FORM)-1, 1), (len(FORM)+.5, .86), (len(FORM)+4, .86)], drift=.0015, window=window)
    lead = song.part('accordion', db=.5, wet=.24, hp=140, bells=[(560, -2.5, 1.2), (2900, -3, 1.5)], lean=.012, loose=.008)
    pulse = song.part('sequencer', db=-1, wet=.2, hp=150, duck=.25, loose=.0015, width=1.2)
    left = song.part('left hand', db=1, pan=-.32, wet=.15, hp=150, bells=[(420, -2, 1)], loose=.005)
    violins = song.part('violins', db=1, lp=8000, pan=-.25, wet=.36, hp=190, bells=[(3000, -6, 1.8)], ride=[(24.9, 0), (25, 4), (32.9, 4), (33, 0)], loose=.01)
    cellos = song.part('cellos', db=-1, pan=.3, wet=.32, hp=80, duck=.15, loose=.01)
    bass = song.part('bass', db=0, wet=0, hp=34, duck=.4, press=2, loose=.002)
    drums = song.part('drums', db=0, wet=.1, hp=32, loose=.003)
    rails = song.part('rails', db=7, wet=.34, hp=45, loose=.004)
    chimes = song.part('chimes', db=2, wet=.5, hp=150)

    for bar, names in ((1, 'B3 E4 F#4 C4'), (33, 'B3 E4 F#4 C4'), (53, 'F#4 E4 C4 B3')):
        chimes.line(bar, 'r:.5 '+' '.join(f'{n}:.5' for n in names.split())+' r:1.5', lambda rng, k, hold, v: p.filt(p.chime(rng, k, v, .7), 900), (.5, .44), touch=1)
    lead.line(9, A, squeeze, (.6, .7, .64, .8, .64), legato=True)
    lead.line(17, A, squeeze, (.68, .78, .7, .88, .7), legato=True)
    lead.line(33, 'B3:3 E4:1 | E4:1 C4:3 | E4:1.5 G4:1.5 B4:1 | A4:1.5 F#4:1.5 D#4:1', squeeze, (.5, .7), legato=True)
    lead.line(37, A, squeeze, (.8, .9, .84, 1., .84), legato=True)
    lead.line(45, A, squeeze, (.84, .94, .88, 1.05, .8), legato=True)
    lead.line(53, "B4:1.5 E5:1.5 F#5:1 | C5:3> B4:1 | B4:1.5 G4:1.5 F#4:1 | E4+G4+B4+E5:1.5 r:2.5", squeeze, (.7, .6, .5), legato=True)
    violins.line(25, B, section('violins'), (.7, .82, .78, .92, .76), legato=True)
    violins.line(37, COUNTER, section('violins'), (.6, .72, .64), legato=True)
    violins.line(45, COUNTER, section('violins'), (.7, .84, .7), legato=True, octave=0)
    violins.line(53, 'G4:4 | E4:4 | G4:4 | B4:1.5 r:2.5', section('violins'), (.6, .4), legato=True)

    for i, symbol in enumerate(FORM):
        bar = i+1
        cell, chord, bed, root = CHORDS[symbol]
        following = CHORDS[FORM[min(i+1, len(FORM)-1)]][3]
        quiet, full, end = 33 <= bar < 37, 37 <= bar < 53, bar >= 53
        if bar < len(FORM):
            cut = 900 if bar < 5 else 1300 if bar < 17 else 1700 if bar < 33 else 600+350*(bar-33) if quiet else 2500 if full else 1500-300*(bar-53)
            sequence(song, pulse, bar, cell.split(), cut, i % 8/8, 2 if bar < 3 else 1, full)
        if bar >= 9:
            cellos.line(bar, f'{bed}:4', section('cellos', .2), (.5, .5) if bar < 17 else (.66, .66), touch=1.02)
        if bar >= 5 and not quiet and not end:
            # The tango bass: long, short on the push, short, short. The sequencer never notices.
            bass.line(bar, f"{root}:1.5 {beside(root, 7)}:.5' {root}:1 {beside(following, -1) if bar % 4 == 0 else beside(root, 7)}:1",
                      lambda rng, k, hold, v: p.pulse_bass(rng, k, hold, v, 420 if bar < 25 else 560), (.78, .78), touch=.78)
        elif bar != 56:
            bass.line(bar, f'{root}:4', lambda rng, k, hold, v: p.pulse_bass(rng, k, hold, v, 260), (.55, .5)) if bar >= 5 else None
        else:
            bass.line(bar, 'E1:1.5 r:2.5', lambda rng, k, hold, v: p.pulse_bass(rng, k, hold, v, 420), (.8, .8))
        if bar >= 5 and not quiet and bar < 55:
            left.line(bar, f"r:1 {chord}:.5' {chord}:.5' r:.5 {chord}:.5' {chord}:1'" if bar % 2 else f"r:1 {chord}:1' r:.5 {chord}:.5' {chord}:.5' r:.5", stab, (.56, .6) if bar < 17 else (.66, .7))
        rails.rows(bar, ('joint: ......7.4.......', 'joint: 7.4.......6.4...')[bar % 2] if bar < 9 or quiet or end else ('joint: ......4.3.......', 'joint: ...4.3.......4.3')[bar % 2],
                   dict(joint=lambda rng, v: p.joint(rng, v)))
        kit = dict(kick=lambda rng, v: p.thump(rng, v)*1.1, tick=lambda rng, v: p.hit(rng, 'hat', 'HitC_v[12]', v, .07)*.18, tap=lambda rng, v: p.brush(rng, v)*3.4,
                   shake=lambda rng, v: p.hit(rng, 'shaker', 'Double_', v, .12)*.14, crash=lambda rng, v: p.hit(rng, 'ride', 'hit_mp1', v, 3)*.12)
        rows = []
        if 9 <= bar < 33 or full:
            rows += ['kick: 8...8...8...8...' if bar % 8 else 'kick: 8...8...8.......']
        if 17 <= bar < 33 or full:
            rows += ['tap: '+('....5..2..2.5..3' if bar % 2 else '....5..2....4243'), 'tick: 3.5.3.5.3.5.3.53']
        if full:
            rows += ['shake: 3243324332433243']
        if bar == 36:
            rows += ['tap: ........2.3.4.56']
        if bar in (17, 25, 37, 45, 53):
            rows += ['crash: 5...............']
        if rows:
            drums.rows(bar, '\n'.join(rows), kit)
    kicks = [n[1]+song.origin for n in song.log if n[0] == 'drums:kick']
    return song, dict(hall=(60, 2.2, 1.2, 4600), wetness=.55, ducks=kicks, drive=1.8, tone=[(300, -2.5, 1.6), (8500, 3, 1.8)],
                      ride=[(1, 1), (9, 0), (25, .5), (32.8, .5), (33, -2), (37, 1.5), (52, 2), (53, 0), (56, 0)])
