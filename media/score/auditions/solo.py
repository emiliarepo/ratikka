"""1b. The tango at walking pace for accordion, double bass and one cello section: Vaihto Hakaniemessä, yksin."""
import players as p
import tango
from company import finger, section, squeeze
from desk import Song, beside

TITLE = 'Vaihto Hakaniemessä, yksin'

A1, A2 = (tango.A1, tango.A2_RETURN)
B = tango.B.replace('\n', ' ').split('|')
FORM = ('Dm A7 '+tango.HEAD+' '+tango.TAIL+' Bb FA Gm7 C7 F Gm Em A7 '+tango.TAIL+' Gm Dm').split()
CELLOS = {11: 'F3:4 | F3:2 E3:2 | D3:4 | D3:4 | G3:2 F3:2 | E3:4 | F3:2 E3:2 | F3:3 r:1',
          19: 'F3:4 | C3:4 | F3:4 | E3:3 C3:1 | A2:4 | D3:4 | G3:4 | E3:3 r:1',
          27: 'r:2 F3:.5 E3:.5 D3:1 | r:1 D3:1 E3:1 F3:1 | G3:4 | A3:3 F3:1 | G3:4 | E3:2 C#3:2 | D3:4 | D3:4 | Bb2:2 D3:2 | D3:4'}


def play(window=None):
    song = Song(1932, 84, 4, len(FORM), tempo=[(1, .9), (3, 1), (9.5, .97), (10.7, .9), (11, 1), (17.6, .93), (19, 1.02), (25.4, .92), (26.7, .82), (27, .98), (33, .95), (35, .86), (36.6, .7), (40, .7)], drift=.014, window=window)
    lead = song.part('accordion', db=0, wet=.26, hp=130, lp=9000, bells=[(560, -2, 1.2), (2900, -3, 1.5)], lean=.02, loose=.014)
    cellos = song.part('cellos', db=0, pan=.3, wet=.36, hp=65, loose=.014)
    bass = song.part('bass', db=-1, wet=.1, hp=38, press=1.8, loose=.008)
    piano = song.part('piano', db=-11, pan=-.25, wet=.26, hp=100, bells=[(300, -2.5, 1.2)], loose=.01)

    lead.line(1, 'A3:1 D4:1 E4:2 | Bb3:1 A3:2 r:1', squeeze, (.42, .5, .4), legato=True)
    lead.line(3, A1+'|'+A2, squeeze, (.46, .58, .52, .66, .48), legato=True)
    lead.line(19, '|'.join(B[8:]), squeeze, (.52, .66, .56, .5), legato=True)
    lead.line(27, A2, squeeze, (.56, .7, .62, .46), legato=True)
    lead.line(35, 'D4:1 G4:1 A4:1 Bb4:1 | A4+D4+F4:4', squeeze, (.42, .3), legato=True)
    for bar, text in CELLOS.items():
        cellos.line(bar, text, section('cellos', .25, .35), (.46, .58, .46), legato=True)
    for i, symbol in enumerate(FORM):
        bar = i+1
        if bar < 3:
            continue
        a, fifth, chord = tango.CHORDS[symbol.split('/')[0]]
        following = tango.CHORDS[FORM[min(i+1, len(FORM)-1)]][0]
        if bar == len(FORM):
            bass.line(bar, 'D2:4', finger(.3), (.55, .55))
            piano.line(bar, 'D3+A3+D4+F4:4', finger(.4, 'piano'), (.42, .42), spread=.05)
            continue
        bass.line(bar, f'{a}:1.5 {fifth}:.5 {a}:1 {beside(following, -1)}:1' if bar % 4 == 2 else f'{a}:2 {fifth}:2' if bar < 11 else f'{a}:1.5 {fifth}:.5 {fifth}:2', finger(.14), (.55, .6), touch=.9)
        x, y, z = chord.split('+')
        if bar >= 11:
            piano.line(bar, f'r:1 {x}:.5 {y}:.5 {z}:1 {y}:1' if bar % 2 else f'r:1 {x}+{z}:1.5 {y}:.5 {z}:1', finger(.2, 'piano'), (.44, .5), touch=1.1)
    return song, dict(hall=(51, 2.1, 1.1, 4300), wetness=.62, drive=1.5, tone=[(290, -2, 1.6), (8500, 2.5, 1.8)])
