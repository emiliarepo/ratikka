"""7. City pop played by the tango band: Merinäköala, seisomapaikka. B minor verse, D major chorus.

From the tango: accordion, strings, bass rhythm and the first tune, three semitones down. From city pop: the chorus,
its chords, the round bass and the clean guitar. The verse ends on F sharp seven and the chorus opens somewhere better.
"""
import city
import players as p
import tango
from company import finger, section, squeeze, stab
from desk import Song, beside

TITLE = 'Merinäköala, seisomapaikka'

DOWN = -3
FORM = ('G F#m Em A11 '+'v '*8+city.CHORUS+' '+'w '*8+city.CHORUS+' G F#m Bm Am/D9 G F#7 Em/A11 D6 '+'G F#m Em/A11 D6').split()
LONG = 'D5:4 | C#5:4 | D5:4 | C5:2 F#5:2 | D5:2 F#5:2 | E5:2 C#5:2 | B4:2 D5:2 | D5:2 E5:2'


def play(window=None):
    song = Song(1212, 104, 4, len(FORM), tempo=[(1, .96), (4, .96), (5, 1), (len(FORM)-1, 1), (len(FORM)+.4, .85), (len(FORM)+4, .85)], swing=.07, unit=.25, drift=.005, window=window)
    lead = song.part('accordion', db=.5, wet=.2, hp=140, bells=[(560, -2.5, 1.2), (2900, -3, 1.5)], lean=.01, loose=.008)
    violins = song.part('violins', db=1, lp=8000, pan=-.28, wet=.34, hp=190, bells=[(3000, -6, 1.8)], ride=[(20.9, 0), (21, 3.5), (28.8, 3.5), (29, 0)], loose=.01)
    cellos = song.part('cellos', db=-1, pan=.34, wet=.3, hp=70, loose=.011)
    left = song.part('left hand', db=.5, pan=-.35, wet=.15, hp=150, bells=[(420, -2, 1)])
    guitar = song.part('rhythm guitar', db=1, pan=.42, wet=.12, hp=260, loose=.005)
    piano = song.part('piano', db=-12.5, pan=.2, wet=.16, hp=110, bells=[(300, -2.5, 1.2)])
    bass = song.part('bass', db=0, wet=.02, hp=36, press=2.3, duck=.2, loose=.004)
    drums = song.part('drums', db=2, wet=.12, hp=35, loose=.004)

    lead.line(1, 'r:4 | r:4 | r:2 A4:.75 D5:.75 E5:.5 | B4:2.5 r:1.5', squeeze, (.5, .62), legato=True)
    lead.line(5, tango.A1, squeeze, (.6, .7, .66, .8, .7), legato=True, up=DOWN)
    lead.line(13, city.HOOK, squeeze, (.76, .84, .78, .92, .8), legato=True)
    # Second verse: the strings have the tune and the accordion comments.
    violins.line(21, tango.A1, section('violins'), (.7, .8, .74, .88, .76), legato=True, up=DOWN)
    lead.line(21, 'r:4 | r:1 A4:.5 Bb4:.5 C5:.5 C#5:.5 D5:1 | r:4 | r:1.5 F5:.5 E5:.5 D5:.5 A4:1 | r:4 | r:2 F5:.5 G5:.5 F5:.5 D5:.5 | r:4 | r:1 E5:.5 F5:.5 G5:.5 F5:.5 E5:.5 C#5:.5', squeeze, (.55, .7), legato=True, up=DOWN)
    lead.line(29, city.HOOK, squeeze, (.82, .9, .84, .98, .84), legato=True)
    lead.line(37, city.HOOK2, squeeze, (.86, .94, .88, 1.05, .84), legato=True)
    lead.line(37, 'r:1.5 G5:1 r:1.5 | r:4 | r:1.5 G5:1 A5:1 r:.5 | r:4 | r:1.5 G5:1 r:1.5 | r:4 | r:4 | r:4', squeeze, (.5, .56), legato=True)
    lead.line(45, 'A4:.75 D5:.75 E5:1 B4:1 A4:.5 | C#5:.75 B4:.75 A4:.5 F#4:1.5 r:.5 | A4:.75 D5:.75 E5:1 F#5:1 E5:.5 | D5:3.5 r:.5', squeeze, (.74, .6, .5), legato=True)
    violins.line(1, 'D5:4 | C#5:4 | B4:4 | A4:3 r:1', section('violins', .3), (.45, .6), legato=True)
    for bar, loud in ((13, (.6, .7)), (29, (.68, .78)), (37, (.76, .88))):
        violins.line(bar, LONG, section('violins'), loud, legato=True)
    violins.line(45, 'D5:4 | C#5:4 | B4:2 E5:2 | F#5:3.5 r:.5', section('violins'), (.6, .45), legato=True)

    head = tango.HEAD.split()
    shapes = city.BASS
    for i, symbol in enumerate(FORM):
        bar = i+1
        if symbol in 'vw':
            a, fifth, chord = tango.CHORDS[head[(bar-5) % 8]]
            low = beside(a, DOWN)
            fifth = beside(fifth, DOWN)
            chord = '+'.join(beside(n, DOWN) for n in chord.split('+'))
            text = f"{low}:1.5 {fifth}:.5' {low if bar % 2 else fifth}:1 {fifth}:1"
            cello = f'{beside(low, 12)}:4'
            left.line(bar, f"r:1 {chord}:.5' {chord}:.5' r:.5 {chord}:.5' {chord}:1'" if bar % 2 else f"r:1 {chord}:1' r:.5 {chord}:.5' {chord}:.5' {chord}:.5'", stab, (.56, .62))
            bass.line(bar, text, p.fretless, (.74, .76), touch=.8)
            cellos.line(bar, cello, section('cellos', .15), (.55, .6), legato=True)
            drums.rows(bar, f"tap: {'....3..2..2.4..3' if bar % 4 == 0 else '....3..2....4.2.'}\nkick: 6.....3.5...3...", dict(
                tap=lambda rng, v: p.brush(rng, v)*3, kick=lambda rng, v: p.thump(rng, v)*.8))
            continue
        first, second = (symbol.split('/')*2)[:2]
        (_, a, t), (_, b, u) = city.CHORDS[first], city.CHORDS[second]
        following = FORM[min(i+1, len(FORM)-1)].split('/')[0]
        following = 'Bm' if following in 'vw' else following
        if bar == len(FORM):
            bass.line(bar, 'D2:3 r:1', p.fretless, (.7, .7), legato=True)
            piano.line(bar, 'D3+A3+B3+F#4:3.5 r:.5', finger(.4, 'piano'), (.6, .6), spread=.03)
            cellos.line(bar, 'D3+A3:3.5 r:.5', section('cellos'), (.55, .5))
            continue
        cellos.line(bar, f'{a.split("+")[0]}:4' if '/' not in symbol else f'{a.split("+")[0]}:2 {b.split("+")[0]}:2', section('cellos', .15), (.6, .62), legato=True)
        if bar >= 3:
            bass.line(bar, city.bass_line(symbol, following, shapes[(bar*3) % 4]), p.fretless, (.8, .82), touch=.96)
            guitar.line(bar, ("{t}:.25' r:.5 {t}:.25' r:.25 {t}:.5' r:.25 {t}:.25' r:.25 {u}:.25' {u}:.5' r:.25 {u}:.25' r:.25", "r:.5 {t}:.25' {t}:.25' r:.5 {t}:.5' r:.25 {u}:.25' r:.5 {u}:.25' {u}:.25' r:.25 {u}:.25'")[bar % 2].format(t=t, u=u),
                        p.clean, (.6, .66), whole=True, touch=.9, accent=.12)
        piano.line(bar, f"{a}:1.25' r:.25 {b}:.5' {b}:1.25' r:.25 {b}:.5'" if bar % 2 else f"{a}:.75' r:.25 {a}:.5' r:.25 {b}:1.25' r:.5 {b}:.5'", finger(.08, 'piano'), (.6, .64), touch=.8)
        kit = dict(kick=lambda rng, v: p.thump(rng, v), snare=lambda rng, v: p.pad(p.band.snare(rng, .8*v))*.32, tap=lambda rng, v: p.brush(rng, v)*3,
                   shake=lambda rng, v: p.hit(rng, 'shaker', 'Double_', v, .14)*.12, crash=lambda rng, v: p.hit(rng, 'ride', 'hit_mp1', v, 3)*.14)
        if bar >= 13:
            rows = [f"kick: {('8..3..7...7.....', '8......37.6....3')[bar % 2]}", f"snare: {'....7..2.2..5676' if bar in (20, 36, 44) else '....7..1....7..1'}", 'shake: 4253425342534253']
            drums.rows(bar, '\n'.join(rows+(['crash: 5...............'] if bar in (13, 29, 37, 45) else [])), kit)
        elif bar >= 3:
            drums.rows(bar, 'shake: 3142314231423142', kit)
    kicks = [n[1]+song.origin for n in song.log if n[0] == 'drums:kick']
    return song, dict(hall=(70, 1.7, 1., 4800), wetness=.55, ducks=kicks, drive=1.7, tone=[(290, -2.5, 1.6), (8500, 3, 1.8)],
                      ride=[(1, 1), (5, -1), (12, -.5), (13, .5), (20, .5), (21, -.5), (28, 0), (29, 1), (37, 2), (44, 2), (45, 0), (48, 0)])
