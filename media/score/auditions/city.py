"""3. City pop, line 12: Ikkunapaikka merelle. D major, 4/4, swung sixteenths."""
import players as p
from desk import Song, beside

TITLE = 'Ikkunapaikka merelle'

CANDIDATES = {
    # Chosen. The motif is pushed ahead of beats two and three, which gives the hook its skip, and each pair of
    # bars ends lower than it began until bar 5 reaches the high A over the same chord as bar 1.
    'shore': '''A4:.75 D5:.75 E5:1> B4:1 A4:.5 | C#5:.75 B4:.75 A4:.5 F#4:1 r:.5 A4:.5 | A4:.75 D5:.75 E5:1> F#5:1 E5:.5 | C5:.75 B4:.75 G4:.5 A4:1.5 r:.5 |
                A4:.75 D5:.75 E5:1 A5:1> F#5:.5 | E5:.75 D5:.75 C#5:.5 A#4:1 C#5:1 | D5:1.5 E5:.5 F#5:.5 G5:.5 F#5:.5 E5:.5 | B4:1 D5:.5 E5:1 D5:1 r:.5''',
    # Rejected: strong, but every phrase starts on the beat, and it sounds like a jingle for the season ticket.
    'jingle': '''D5:1 E5:1 F#5:1 A5:1 | G5:2 E5:2 | C#5:1 D5:1 E5:1 G5:1 | F#5:4 | B4:1 D5:1 F#5:1 B5:1 | A5:2 F#5:2 | G5:1 F#5:1 E5:1 C#5:1 | D5:4''',
    # Rejected: the best groove and no tune, five notes in the same small hand position.
    'riff': '''A4:.5 B4:.5 D5:.75 B4:.75 A4:.5 F#4:1 | r:1 A4:.5 B4:.5 D5:.75 E5:.75 D5:.5 | A4:.5 B4:.5 D5:.75 B4:.75 A4:.5 F#4:1 | r:2 E4:.5 F#4:.5 A4:1 |
               A4:.5 B4:.5 D5:.75 B4:.75 A4:.5 F#4:1 | r:1 A4:.5 B4:.5 D5:.75 E5:.75 D5:.5 | G4:.5 A4:.5 B4:.75 D5:.75 E5:1.5 | D5:4''',
}
HOOK = CANDIDATES['shore']
HOOK2 = HOOK.replace('B4:1 D5:.5 E5:1 D5:1 r:.5', 'B4:.5 C#5:.5 D5:3')
VERSE = '''r:.5 F#4:.5 A4:.5 B4:1 A4:1 r:.5 | r:.5 F#4:.5 A4:.5 D5:1 C#5:.5 A4:1 | r:.5 G4:.5 B4:.5 D5:1 B4:1 r:.5 | A4:.75 G4:.75 E4:.5 F#4:1.5 r:.5 |
           r:.5 F#4:.5 A4:.5 B4:1 D5:1 r:.5 | r:.5 F#5:.5 E5:.5 D5:1 C#5:.5 A4:1 | r:.5 G4:.5 B4:.5 D5:1 E5:1 F#5:.5 | G5:.75 F#5:.75 E5:.5 C#5:1.5 r:.5'''
CLIMB = '''B4:1.5 D5:.5 G5:1.5 F#5:.5 | E5:1.5 C#5:.5 A4:2 | A4:1.5 C#5:.5 F#5:1.5 E5:.5 | D5:1.5 B4:.5 F#4:2 | G4:.5 B4:.5 D5:.5 F#5:.5 E5:2 | E5:.75 F#5:.75 G5:.5 A5:1.5 r:.5'''
SOLO = '''r:.5 D5:.5 E5:.5 F#5:.5 A5:.75 F#5:.75 E5:.5 | F#5:.25 E5:.25 C#5:.5 A4:1 r:.5 C#5:.5 E5:.5 A5:.5 | B5:1.5 A5:.25 F#5:.25 E5:.5 D5:1 r:.5 | C5:.5 D5:.25 E5:.25 G5:1 F#5:.5 D5:.5 B4:1 |
          r:.5 A4:.25 B4:.25 D5:.5 E5:.5 F#5:.75 A5:.75 B5:.5 | A#5:.5 C#6:.5 E5:.5 G5:.5 F#5:1.5 r:.5 | G5:.5 F#5:.25 E5:.25 D5:.5 B4:.5 G4:.5 B4:.5 D5:.5 G5:.5 | F#5:.75 E5:.75 D5:.5 E5:1.5 r:.5'''

# name: bass root, keys, guitar top
CHORDS = {
    'G': ('G1', 'F#3+A3+B3+D4', 'B4+D5+F#5'), 'F#m': ('F#1', 'E3+A3+C#4+E4', 'A4+C#5+E5'), 'Bm': ('B1', 'F#3+A3+C#4+D4', 'A4+C#5+D5'), 'Am': ('A1', 'G3+B3+C4+E4', 'G4+C5+E5'),
    'D9': ('D2', 'F#3+C4+E4+A4', 'F#4+C5+E5'), 'F#7': ('F#1', 'E3+A#3+C#4+F#4', 'A#4+C#5+E5'), 'Em': ('E1', 'G3+B3+D4+F#4', 'B4+D5+F#5'), 'A13': ('A1', 'G3+B3+C#4+F#4', 'G4+C#5+F#5'),
    'A11': ('A1', 'G3+B3+D4+E4', 'G4+B4+D5'), 'D': ('D2', 'F#3+A3+C#4+E4', 'A4+C#5+E5'), 'D6': ('D2', 'F#3+A3+B3+E4', 'A4+B4+E5')}
CHORUS = 'G F#m Bm Am/D9 G F#7 Em A11'
VAMP = 'G F#m Em A11 '
# Intro 4, verse 8, climb 6, chorus 16, guitar solo 8, last chorus 8, tag 4: 54 bars.
FORM = (VAMP + 'D Bm Em A13 D Bm Em A13 G A13 F#m Bm Em A11 ' + CHORUS + ' G F#m Bm Am/D9 G F#7 Em/A11 D6 ' + CHORUS + ' G F#m Bm Am/D9 G F#7 Em/A11 D6 G F#m Em/A11 D6').split()

# Beat, note, length. R root, 8 octave, 5 fifth, 7 seventh, L a leading note into the next bar.
BASS = (((0, 'R', 1.25), (1.5, '8', .4), (2, 'R', .4), (2.5, '5', .7), (3.25, '7', .4), (3.75, 'L', .22)),
        ((0, 'R', .9), (1, '8', .3), (1.75, 'R', .22), (2, 'R', .8), (3, '5', .4), (3.5, '8', .22), (3.75, 'L', .22)),
        ((0, 'R', .7), (.75, 'R', .22), (1.5, '8', .4), (2.25, '5', .22), (2.5, 'R', .9), (3.5, '7', .4)),
        ((0, 'R', 1.4), (1.75, '8', .22), (2.5, '8', .22), (2.75, '7', .22), (3, '5', .7), (3.75, 'L', .22)))
STAB = {19: "r:1.5 {t}:.25' r:1.75 {t}:.5'", 20: "r:2.5 {t}:.25' {t}:.25' r:1", 22: "r:1.5 {t}:.5 r:.5 {u}:1.5>", 24: "r:2 {t}:.25' r:.5 {t}:1.25>", 26: "r:.5 {t}:.25' r:.25 {t}:1> r:2"}


def bass_line(symbol, following, shape):
    """Write one bar of bass as text."""
    text, at = [], 0
    halves = (symbol.split('/')*2)[:2]
    for beat, which, length in shape:
        root = CHORDS[halves[beat >= 2]][0]
        seventh = 11 if halves[beat >= 2] in ('G', 'D') else 10
        note = beside(CHORDS[following][0], -1) if which == 'L' else beside(root, {'R': 0, '8': 12, '5': 7, '7': seventh}[which])
        if beat > at:
            text.append(f'r:{beat-at}')
        text.append(f'{note}:{length}')
        at = beat+length
    return ' '.join(text+([f'r:{4-at}'] if at < 4 else []))


def play(window=None):
    song = Song(1984, 108, 4, 54, tempo=[(1, 1), (53, 1), (54.2, .92), (58, .92)], swing=.14, unit=.25, drift=.003, window=window)
    lead = song.part('lead synth', db=1.5, wet=.24, hp=170, lean=.008, loose=.006, bells=[(2800, -2.5, 1.1)])
    solo = song.part('solo guitar', db=2, pan=.12, wet=.26, hp=170, lp=4500, lean=.016, loose=.008, bells=[(2700, -4, 1.5)])
    keys = song.part('electric piano', db=-3, ride=[(4.9, 0), (5, 3.5), (12.9, 3.5), (13, 0)], pan=-.12, wet=.2, hp=130, width=1.25, lean=.004, loose=.006)
    guitar = song.part('rhythm guitar', db=2, pan=.42, wet=.12, hp=260, loose=.005)
    brass = song.part('brass', db=-1, wet=.24, hp=170, loose=.005, bells=[(2600, -2, 1.2)])
    pad = song.part('pad', db=-5, wet=.3, hp=220, width=1.3, duck=.25)
    bass = song.part('bass', db=0, wet=0, hp=36, press=2.4, duck=.3, lean=.003, loose=.004, bells=[(850, 2, 1.4)])
    drums = song.part('drums', db=3, wet=.09, hp=35, loose=.003)
    lyric = lambda rng, k, hold, v, origin=None: p.lyric(rng, k, hold, v, origin)
    crystal = lambda rng, k, hold, v: p.crystal(rng, k, hold, v)
    string = lambda rng, k, hold, v: p.single(rng, k, hold, v, -1.6 if hold > .5 else 0)

    # The window opens on the motif, keys and guitar talk through the verse, and the synth owns the chorus.
    lead.line(1, 'r:4 | r:4 | r:2 A4:.75 D5:.75 E5:.5 | B4:2.5 r:1.5', lyric, (.4, .55), legato=True)
    keys.line(5, VERSE, crystal, (.74, .84, .74, .92), touch=1.)
    solo.line(6, 'r:3 E4:.5 F#4:.5 | r:4 | r:2.5 A4:.5 B4:.5 D5:.5 | r:4 | r:4 | r:4 | r:2.5 E5:.5 G5:.5 E5:.5', string, (.45, .6))
    lead.line(13, CLIMB, lyric, (.56, .68, .84), legato=True)
    lead.line(19, HOOK+'|'+HOOK2, lyric, (.76, .84, .78, .92, .8), legato=True)
    solo.line(35, SOLO, string, (.74, .86, .8, .96, .82), touch=1.)
    lead.line(43, HOOK2, lyric, (.84, .9, .84, 1., .86), legato=True)
    keys.line(43, 'A5:.75 D6:.75 E6:1 B5:1 r:.5 | r:4 | A5:.75 D6:.75 E6:1 F#6:1 r:.5 | r:4 | A5:.75 D6:.75 E6:1 A6:1 r:.5 | r:4 | r:4 | r:4', crystal, (.4, .5))
    lead.line(51, 'A4:.75 D5:.75 E5:1 B4:1 A4:.5 | C#5:.75 B4:.75 A4:.5 F#4:1.5 r:.5 | A4:.75 D5:.75 E5:1 F#5:1 E5:.5 | D5:3.5 r:.5', lyric, (.74, .6, .5), legato=True)

    rng = p.np.random.default_rng(12)
    before = None
    for i, symbol in enumerate(FORM):
        bar, following = i+1, FORM[min(i+1, len(FORM)-1)].split('/')[0]
        first, second = (symbol.split('/')*2)[:2]
        (_, a, t), (_, b, u) = CHORDS[first], CHORDS[second]
        verse, chorus, alone, last = 5 <= bar < 13, 19 <= bar < 35 or 43 <= bar < 54, 35 <= bar < 43, bar == 54
        if last:
            keys.line(54, 'D3+A3+B3+F#4+B4:4', crystal, (.6, .6), spread=.03)
            pad.line(54, 'F#3+A3+B3+E4:4', p.veil, (.6, .6), whole=True)
            bass.line(54, 'D2:3 r:1', p.fretless, (.7, .7), legato=True)
            continue
        # Keys: short pushes in the verse gaps, anticipated chords in the chorus.
        comp = f"r:3 {b}:.5' r:.5" if verse else f"{a}:1.25 r:.25 {b}:.5' {b}:1.25 r:.25 {b}:.5'" if bar % 2 else f"{a}:.75 r:.25 {a}:.5' r:.25 {b}:1.25 r:.5 {b}:.5'"
        keys.line(bar, comp, crystal, (.5, .55) if chorus or alone else (.46, .5), touch=.98)
        if verse:
            keys.line(bar, f'{a}:3 r:1', crystal, (.36, .36))
        if bar >= 3:
            shape = BASS[int(rng.choice([j for j in range(4) if j != before]))]
            before = BASS.index(shape)
            bass.line(bar, bass_line(symbol, following, shape), p.fretless, (.72, .74) if bar < 19 else (.84, .86), touch=.96)
            scratch = ("{t}:.25' x r:.25 {t}:.25' r:.25 {t}:.5' r:.25 {t}:.25' r:.25 {u}:.25' {u}:.5' r:.25 {u}:.25' r:.5", "r:.5 {t}:.25' {t}:.25' r:.5 {t}:.5' r:.25 {u}:.25' r:.5 {u}:.25' {u}:.25' r:.25 {u}:.25'")[bar % 2]
            guitar.line(bar, scratch.replace(' x', '').format(t=t, u=u), p.clean, (.56, .6) if verse else (.68, .74), whole=True, touch=.9, accent=.12)
        if bar < 5 or bar >= 13:
            pad.line(bar, f'{a}:4' if '/' not in symbol else f'{a}:2 {b}:2', p.veil, (.62, .62) if chorus else (.5, .5), whole=True, touch=1.)
        spot = bar if bar < 35 else bar-24 if 43 <= bar < 51 else 0
        if spot in STAB or spot-8 in STAB and bar < 35:
            low = lambda c: '+'.join(CHORDS[c][1].split('+')[1:])+'+'+CHORDS[c][2].split('+')[0]
            brass.line(bar, STAB[spot if spot in STAB else spot-8].format(t=low(first), u=low(second)), p.horns, (.74, .8), whole=True)
        if bar in (18, 34, 42):
            brass.line(bar, "r:1 G3+B3+E4:.5' G3+B3+E4:.5' A3+C#4+F#4:.75' B3+D4+G4:1.25>" if bar != 34 else "r:2 F#3+A3+D4:.75' A3+C#4+E4:1.25>", p.horns, (.7, .92), whole=True)
        kit = dict(kick=lambda rng, v: p.thump(rng, v), snare=lambda rng, v: p.pad(p.band.snare(rng, v))*.36, clap=lambda rng, v: p.pad(p.band.snare(rng, .6*v))*.2,
                   hat=lambda rng, v: p.hit(rng, 'hat', 'HitC_v[234]', v, .12)*.13, open=lambda rng, v: p.hit(rng, 'hat', 'HitLoose|HitOC', v, .3)*.1,
                   shake=lambda rng, v: p.hit(rng, 'shaker', 'Double_', v, .14)*.1, crash=lambda rng, v: p.hit(rng, 'ride', 'hit_f1', v, 3)*.2, tom=lambda rng, v: p.pad(p.band.tom(rng, 47-int(v*9), v))*.4)
        if bar >= 5:
            fill = bar in (12, 18, 26, 34, 42, 50)
            kicks = ('8..3..7...7.....', '8......37.6....3')[bar % 2]
            snares = '....7..2.2..5676' if fill else ('....7..1.1..7...', '....7....2..7..1')[bar % 2]
            rows = f'kick: {kicks}\nsnare: {snares}\nhat: {"6354635463546354" if not chorus else "5464546454645464"}'
            if chorus or alone:
                rows += '\nopen: ..............5.' if bar % 2 else '\nopen: ......4.......5.'
                rows += '\nshake: 4253425342534253'
            if bar in (19, 27, 35, 43, 51):
                rows += '\ncrash: 6...............'
            if fill:
                rows += '\ntom: ..........5.67..'
            drums.rows(bar, rows, kit)
        elif bar >= 3:
            drums.rows(bar, 'shake: 3142314231423142' + ('\nsnare: ............4567\nkick: ........6.6.....' if bar == 4 else ''), kit)
    kicks = [n[1]+song.origin for n in song.log if n[0] == 'drums:kick']
    return song, dict(hall=(12, 1.5, .9, 5200), wetness=.5, ducks=kicks, drive=1.8, tone=[(260, -3, 1.6), (8500, 2.5, 1.8)],
                      ride=[(1, 5), (2.8, 4), (3.2, 0), (5, -2), (12, -2.5), (13, -1.5), (18, 0), (19, 1), (34, 1.5), (35, -.5), (42, .5), (43, 2), (50, 2), (51, 0), (54, -1)])
