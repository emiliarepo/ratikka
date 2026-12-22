"""3b. City pop without the big chorus: Ikkunapaikka, varjon puoli. Keys, one guitar, bass and a shaker."""
import city
import players as p
from desk import Song

TITLE = 'Ikkunapaikka, varjon puoli'

FORM = (city.VAMP+'D Bm Em A13 D Bm Em A13 '+city.CHORUS+' G A13 F#m Bm Em A11 '+city.CHORUS.replace('Em A11', 'Em/A11 D6')+' G F#m Em/A11 D6').split()


def play(window=None):
    song = Song(1986, 92, 4, len(FORM), tempo=[(1, 1), (len(FORM)-1, 1), (len(FORM)+.4, .88), (len(FORM)+4, .88)], swing=.12, unit=.25, drift=.005, window=window)
    guitar = song.part('guitar', db=0, pan=.12, wet=.32, hp=160, lp=4200, bells=[(2700, -3, 1.5)], lean=.016, loose=.009)
    keys = song.part('electric piano', db=-5, ride=[(4.9, 0), (5, 2.5), (12.8, 2.5), (13, 0), (20.8, 0), (21, 2.5), (26.8, 2.5), (27, 0)], pan=-.12, wet=.26, hp=130, width=1.25, lean=.005, loose=.008)
    pad = song.part('pad', db=-6, wet=.36, hp=200, width=1.3)
    bass = song.part('bass', db=-1.5, wet=.02, hp=36, press=2, loose=.006)
    drums = song.part('drums', db=0, wet=.14, hp=40, loose=.005)
    crystal = lambda rng, k, hold, v: p.crystal(rng, k, hold, v)
    string = lambda rng, k, hold, v: p.single(rng, k, hold+.1, v*.9, -1 if hold > .6 else 0)

    guitar.line(1, 'r:4 | r:4 | r:2 A4:.75 D5:.75 E5:.5 | B4:2.5 r:1.5', string, (.42, .5))
    keys.line(5, city.VERSE, crystal, (.6, .7, .62, .74), touch=1.04)
    guitar.line(13, city.HOOK, string, (.52, .62, .54, .68, .54), touch=1.02)
    keys.line(21, city.CLIMB, crystal, (.56, .66, .72), touch=1.04)
    guitar.line(27, city.HOOK2, string, (.58, .68, .6, .74, .56), touch=1.02)
    guitar.line(35, 'A4:.75 D5:.75 E5:1 B4:1 A4:.5 | C#5:.75 B4:.75 A4:.5 F#4:1.5 r:.5 | A4:.75 D5:.75 E5:1 F#5:1 E5:.5 | D5:3.5 r:.5', string, (.54, .4), touch=1.02)
    for i, symbol in enumerate(FORM):
        bar, following = i+1, FORM[min(i+1, len(FORM)-1)].split('/')[0]
        first, second = (symbol.split('/')*2)[:2]
        a, b = city.CHORDS[first][1], city.CHORDS[second][1]
        if bar == len(FORM):
            keys.line(bar, 'D3+A3+B3+F#4:4', crystal, (.45, .45), spread=.05)
            bass.line(bar, 'D2:3 r:1', p.fretless, (.55, .55), legato=True)
            continue
        keys.line(bar, f'{a}:2.5 {b}:1.5' if bar % 2 else f"{a}:1.5 r:.5 {b}:2", crystal, (.38, .42), touch=1., spread=.012)
        pad.line(bar, f'{a}:4' if '/' not in symbol else f'{a}:2 {b}:2', lambda rng, k, hold, v: p.veil(rng, k, hold, v, 900, .6), (.46, .5), whole=True, touch=1.02)
        if bar >= 3:
            bass.line(bar, city.bass_line(symbol, following, city.BASS[3 if bar % 2 else 2]), p.fretless, (.58, .62), touch=.98)
        if bar >= 5 and bar < 35:
            drums.rows(bar, 'shake: 3142314231423142'+('\nkick: 5.......4.3.....\nknock: ....3.......3...' if bar >= 13 else ''), dict(
                shake=lambda rng, v: p.hit(rng, 'shaker', 'Double_', v, .14)*.12, kick=lambda rng, v: p.thump(rng, v)*.8, knock=lambda rng, v: p.brush(rng, v)*3))
    return song, dict(hall=(86, 1.8, 1., 4800), wetness=.55, drive=1.6, tone=[(280, -3, 1.6), (8500, 3, 1.8)], ride=[(1, 2), (5, 0), (38, 0)])
