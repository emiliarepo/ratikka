"""8. Night and rain: Tyhjä vaunu, valot päällä. A minor, slow and straight.

From the tango: the sighing motif, the accordion and the lone violin. From the Metro: a sequencer at half speed, the
pad and distant rail joints. No swing, no electric piano, no brushes.
"""
import players as p
from company import section, sequence, squeeze
from desk import Song

TITLE = 'Tyhjä vaunu, valot päällä'

A = '''r:1 E4:1 A4:1 B4:1 | F4:3> E4:1 | r:1 D4:1 F4:1 A4:1 | G#4:3 B4:1 |
       r:1 E4:1 A4:1 B4:1 | C5:2 A4:2 | D5:1.5 C5:.5 B4:1 A4:1 | '''
B = '''G4:1 C5:1 D5:1 A4:1 | B4:3 G4:1 | A4:1 E5:1 D5:1 C5:1 | A4:3 r:1 |
       F4:1 A4:1 D5:1 F5:1 | E5:2> C5:2 | B4:1 G#4:1 E4:1 G#4:1 | B4:3 r:1'''
FORM = 'Am Am F E7 Am F Dm E7 Am F Dm E7 Am F Dm E7 Am F Dm Am C G Am F Dm C E7 E7 Am F Dm E7 Am F Dm E7 Am F Am Am'.split()
CHORDS = {
    'Am': ('A3 E4 A4 B3 E4 C5 A4 E4', 'E3+A3+C4+E4', 'A1', 'C3'), 'F': ('A3 F4 G4 C4 F4 C5 A4 C4', 'F3+A3+C4+G4', 'F1', 'A2'),
    'Dm': ('A3 D4 F4 A3 D4 A4 F4 E4', 'F3+A3+D4', 'D2', 'F2'), 'E7': ('B3 E4 G#4 B3 D4 B4 G#4 D4', 'E3+G#3+B3+D4', 'E1', 'G#2'),
    'C': ('G3 E4 G4 C4 E4 C5 G4 D4', 'E3+G3+C4+D4', 'C2', 'E2'), 'G': ('B3 D4 G4 B3 D4 B4 G4 A3', 'D3+G3+B3+D4', 'G1', 'B2')}


def play(window=None):
    song = Song(2330, 80, 4, len(FORM), tempo=[(1, .97), (5, 1), (36, 1), (38, .95), (40.5, .8), (44, .8)], drift=.004, window=window)
    lead = song.part('accordion', db=0, wet=.36, hp=130, lp=6500, bells=[(2900, -3, 1.5)], lean=.02, loose=.012)
    violin = song.part('violin', db=1, pan=.18, wet=.5, hp=190, lp=7000, bells=[(3200, -5, 1.5)], lean=.02, loose=.014)
    pulse = song.part('sequencer', db=-5, wet=.42, hp=150, loose=.003, width=1.3)
    pad = song.part('pad', db=-2, wet=.4, hp=120, width=1.35)
    cellos = song.part('cellos', db=0, pan=-.3, wet=.42, hp=60, loose=.014)
    bass = song.part('bass', db=-7.5, wet=0, hp=34, loose=.004)
    drums = song.part('drums', db=-2, wet=.3, hp=34, loose=.004)
    rails = song.part('rails', db=2, wet=.6, hp=45, lp=1400, loose=.008)

    lead.line(5, A+'G#4:1 B4:3', squeeze, (.42, .52, .46, .6, .46), legato=True)
    violin.line(13, A.replace('D5:1.5 C5:.5 B4:1 A4:1 | ', 'D5:1 B4:1 G#4:1 B4:1 | A4:3 r:1'), section('violin', .14, .24), (.46, .58, .5, .64, .48), legato=True, up=0)
    lead.line(21, B, squeeze, (.5, .62, .56, .7, .5), legato=True)
    violin.line(21, 'E4:4 | D4:4 | C5:4 | C5:3 r:1 | A4:4 | G4:2 E4:2 | G#4:4 | G#4:3 r:1', section('violin', .2, .3), (.36, .46, .36), legato=True)
    lead.line(29, A+'G#4:1 B4:3', squeeze, (.54, .64, .58, .72, .54), legato=True)
    violin.line(29, 'C5:4 | A4:2 C5:2 | A4:2 F4:2 | B4:4 | C5:2 E5:2 | F5:2 E5:2 | F5:3 D5:1 | B4:3 r:1', section('violin', .2, .3), (.4, .54, .4), legato=True)
    lead.line(37, 'r:1 E4:1 A4:1 B4:1 | F4:3> E4:1 | r:1 E4:1 A4:1 B4:1 | A3+E4+A4:4', squeeze, (.44, .3), legato=True)

    for i, symbol in enumerate(FORM):
        bar = i+1
        cell, chord, root, low = CHORDS[symbol]
        if bar < 39:
            cut = 620+260*p.np.sin(bar*.55)+(350 if 21 <= bar < 37 else 0)
            sequence(song, pulse, bar, cell.split(), cut, 0, 2 if bar < 21 else 1)
        if bar >= 3:
            pad.line(bar, f'{chord}:4', lambda rng, k, hold, v: p.veil(rng, k, hold, v, 950, .7), (.55, .55), whole=True, touch=1.02)
            bass.line(bar, f'{root}:4' if bar % 2 or bar < 13 else f'{root}:2.5 {root}:1.5', lambda rng, k, hold, v: p.pulse_bass(rng, k, hold, v, 250), (.55, .56), touch=.98)
        if bar >= 13:
            cellos.line(bar, f'{low}:4', section('cellos', .4, .4), (.45, .5), legato=True)
        if 13 <= bar < 37:
            drums.rows(bar, 'kick: 6.......5.......' if bar % 2 else 'kick: 6.....3.5.......', dict(kick=lambda rng, v: p.felt(rng, v)))
        rails.rows(bar, ('joint: ..........5.3...', 'joint: 5.3.............')[bar % 2], dict(joint=lambda rng, v: p.joint(rng, v)))
    return song, dict(hall=(23, 3., 1.5, 3800), wetness=.7, drive=1.6, tone=[(300, -2.5, 1.6), (7500, 3, 2)],
                      ride=[(1, 0), (13, 0), (21, 1), (36, 1.5), (37, 0), (39.5, -2), (40.4, -7), (41, -16)])
