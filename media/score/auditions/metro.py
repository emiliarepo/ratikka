"""4. Metro: Seuraava asema, sama tunneli. E dorian, 4/4, straight sixteenths."""
import players as p
from desk import Song, beside

TITLE = 'Seuraava asema, sama tunneli'

CANDIDATES = {
    # Chosen. The motif in dotted steps, three against the pulse's four, which is how rail joints fall against a
    # beat. The first four bars ask with the C sharp, the last four answer with the C natural chord under B.
    'line': '''B4:1.5 E5:1.5 F#5:1 | C#5:3 B4:1 | B4:1.5 E5:1.5 G5:1 | F#5:2 E5:2 |
               E5:1.5 G5:1.5 B5:1 | A5:3 G5:1 | F#5:1.5 D5:1.5 E5:1 | B4:3 r:1''',
    # Rejected: beautiful over one chord, but it never needs the next bar and the build has nothing to lift.
    'signal': '''B4:4 | E5:4 | F#5:4 | C#5:4 | B4:4 | E5:4 | G5:4 | F#5:4''',
    # Rejected: eighth notes compete with the sequencer, so tune and pulse blur together.
    'express': '''B4:.5 E5:.5 F#5:.5 C#5:.5 B4:1 E4:1 | F#4:.5 G4:.5 B4:.5 D5:.5 C#5:2 | B4:.5 E5:.5 F#5:.5 G5:.5 F#5:1 E5:1 | D5:.5 C#5:.5 B4:.5 A4:.5 B4:2 |
                  C5:.5 E5:.5 G5:.5 B5:.5 A5:1 G5:1 | F#5:.5 E5:.5 D5:.5 E5:.5 C5:2 | B4:.5 D5:.5 F#5:.5 A5:.5 G5:1 E5:1 | E5:4''',
}
TUNE = CANDIDATES['line']
HIGH = TUNE.replace('F#5:1.5 D5:1.5 E5:1 | B4:3 r:1', 'F#5:1.5 A5:1.5 B5:1 | E5:3 r:1')
ANSWER = '''r:2 G4:1 A4:1 | r:1 G4:1 F#4:1 E4:1 | r:2 B4:1 D5:1 | r:1 D5:1 C#5:1 B4:1 | r:2 C5:1 E5:1 | r:1 E5:1 D5:1 C5:1 | r:2 D5:1 C5:1 | r:1 G4:1 A4:1 B4:1'''
# Eight bars: E minor, E over C sharp, C major seventh, B minor.
ROUND = 'Em Em A9 A9 C C Bm D'.split()
VEIL = {'Em': 'E3+G3+B3+D4+F#4', 'A9': 'E3+A3+C#4+F#4+B4', 'C': 'C3+G3+B3+E4', 'Bm': 'B2+F#3+A3+D4', 'D': 'D3+F#3+A3+E4'}
ROOT = {'Em': 'E1', 'A9': 'A1', 'C': 'C2', 'Bm': 'B1', 'D': 'D2'}
# The motif itself is the sequencer: B E F# C#, and the last note bends to fit each chord.
CELL = {'Em': 'B3 E4 F#4 B3 E4 G4 F#4 D4', 'A9': 'B3 E4 F#4 C#4 E4 A4 F#4 C#4', 'C': 'B3 E4 G4 C4 E4 B4 G4 C4', 'Bm': 'B3 D4 F#4 A3 D4 A4 F#4 A3', 'D': 'A3 D4 F#4 A3 E4 A4 F#4 D4'}

# Stations: first bar, chime notes. Each station adds a layer and the chime climbs a step.
STOPS = {1: 'B4 E5 F#5 C#5', 9: 'B4 E5 F#5 C#5', 17: 'E5 B5 A5 F#5', 33: 'C5 G5 E5 B4', 41: 'B4 E5 F#5 B5', 57: 'F#5 E5 C#5 B4'}


def play(window=None):
    song = Song(1982, 120, 4, 62, drift=.0006, window=window)
    lead = song.part('lead', db=3.5, wet=.34, hp=170, loose=.005, bells=[(2700, -2, 1.1)], duck=.12)
    answer = song.part('answer', db=-1, pan=-.3, wet=.42, hp=190, duck=.15, loose=.006)
    pulse = song.part('sequencer', db=.5, wet=.2, hp=150, duck=.3, loose=.0015, width=1.2)
    glass = song.part('glass', db=2, pan=.35, wet=.4, hp=300, loose=.003)
    pad = song.part('pad', db=0, wet=.36, hp=130, duck=.38, width=1.35)
    bass = song.part('bass', db=.5, wet=0, hp=34, duck=.5, loose=.0015, press=2)
    drums = song.part('drums', db=1, wet=.1, hp=32, loose=.0025)
    rails = song.part('rails', db=8, wet=.34, hp=45, loose=.004)
    chimes = song.part('chimes', db=3, wet=.5, hp=200)
    lyric = lambda rng, k, hold, v, origin=None: p.lyric(rng, k, hold, v, origin, .16)

    for bar, names in STOPS.items():
        chimes.line(bar, 'r:.5 '+' '.join(f'{n}:.5' for n in names.split())+' r:1.5', lambda rng, k, hold, v: p.chime(rng, k, v, .7), (.62, .56), touch=1)
    lead.line(17, TUNE, lyric, (.62, .74, .66), legato=True)
    lead.line(25, HIGH, lyric, (.7, .84, .72), legato=True)
    # In the tunnel the tune is only its first notes, twice as slow and an octave down.
    lead.line(33, 'B3:3 E4:1 | E4:2 F#4:2 | C#4:4 | B3:4 | E4:3 G4:1 | G4:2 B4:2 | A4:4 | F#4:3 r:1', lyric, (.5, .6, .7), legato=True)
    lead.line(41, TUNE, lyric, (.82, .92, .84), legato=True)
    lead.line(49, HIGH, lyric, (.88, 1., .84), legato=True)
    lead.line(57, 'B4:1.5 E5:1.5 F#5:1 | C#5:3 r:1 | B4:1.5 E5:1.5 F#5:1 | E5:4', lyric, (.6, .4), legato=True)
    answer.line(25, ANSWER, lambda rng, k, hold, v: p.tine(rng, k, hold+.3, v), (.5, .62), touch=1)
    answer.line(41, ANSWER, lambda rng, k, hold, v: p.tine(rng, k, hold+.3, v), (.6, .7), touch=1)
    answer.line(49, ANSWER, lambda rng, k, hold, v: p.tine(rng, k, hold+.3, v), (.7, .78), touch=1)
    lead_low = 'E4:1.5 B4:1.5 B4:1 | A4:3 F#4:1 | E4:1.5 B4:1.5 D5:1 | C#5:2 A4:2 | G4:1.5 E5:1.5 G5:1 | E5:3 C5:1 | D5:1.5 F#5:1.5 F#5:1 | A4:3 r:1'
    lead.line(49, lead_low, lyric, (.5, .6, .5), legato=True)

    for bar in range(1, 63):
        chord = ROUND[(bar-1) % 8] if bar < 57 else ('Em A9 Em A9 Em Em'.split()[bar-57])
        tunnel, full = 33 <= bar < 41, 41 <= bar < 57
        # The filter opens between stations and closes at each platform.
        progress = ((bar-1) % 8)/8
        base = 650 if bar < 9 else 900 if bar < 17 else 1250 if bar < 33 else 420+260*(bar-33) if tunnel else 1700 if full else 1300-200*(bar-57)
        notes = CELL[chord].split()
        if bar < 62:
            order = [0, 1, 2, 3, 4, 1, 2, 5, 0, 1, 2, 3, 6, 5, 4, 7]
            for i, j in enumerate(order):
                if bar < 5 and i % 4 in (1, 3) or bar >= 60 and i % 4:
                    continue
                beat = (bar-1)*4+i/4
                if not pulse.inside(beat):
                    continue
                k = p.studio.pitch(notes[j])
                v = (.82, .5, .66, .56)[i % 4]*(1.12 if i in (0, 6, 12) else 1)*pulse.rng.uniform(.94, 1.05)
                at = pulse.moment(beat)
                cut = 1.6*base*(1+.55*progress+.25*p.np.sin(beat*.7))
                if not song.silent:
                    pulse.put(at, p.pluck(pulse.rng, k, .11+.05*(i % 4 == 0), v, cut, .5*p.np.sin(beat*1.1)))
                    if full and i % 4 == 2:
                        pulse.put(at, p.pluck(pulse.rng, k+12, .09, v*.55, cut*1.4, -.6))
                song.log.append(('sequencer', at-song.origin, .12, k, beat, at-song.seconds(beat)))
        if bar >= 5 and bar % 2 and bar < 61:
            following = chord if bar == 57 else ROUND[bar % 8]
            pad.line(bar, f'{VEIL[chord]}:4 | {VEIL[following if bar < 57 else "A9" if bar < 60 else "Em"]}:4', lambda rng, k, hold, v: p.veil(rng, k, hold, v, 1000+500*v, .35), (.5, .56) if bar < 17 else (.62, .66) if not full else (.74, .78), whole=True, touch=1.02)
        if bar == 61:
            pad.line(61, 'E3+B3+D4+F#4+G4:8'.replace(':8', ':4')+' | E3+B3+E4+F#4+G4:4', lambda rng, k, hold, v: p.veil(rng, k, hold, v, 1100, .4), (.5, .4), whole=True, touch=1.05)
        if 9 <= bar < 33 or full or 57 <= bar < 59:
            r = ROOT[chord]
            o = r[:-1]+str(int(r[-1])+1)
            shapes = (f"r:.5 {r}:.5 r:.25 {r}:.5 {o}:.25' r:.5 {r}:.5 r:.25 {r}:.25 {o}:.5'", f"r:.5 {r}:.5 r:.5 {r}:.25 {r}:.25 r:.5 {r}:.5 {o}:.5' {beside(r, 7)}:.5")
            bass.line(bar, shapes[bar % 2], lambda rng, k, hold, v: p.pulse_bass(rng, k, hold, v, 330 if bar < 17 else 480 if bar < 33 else 620), (.72, .74) if bar < 33 else (.84, .86), touch=.92)
        elif tunnel or bar >= 59:
            if bar % 2 and bar < 61 or bar == 61:
                bass.line(bar, f'{ROOT[chord]}:4', lambda rng, k, hold, v: p.pulse_bass(rng, k, hold*1.7, v, 260), (.6, .6))
        # Rail joints: two bogies, two wheels each. They speed up as the train leaves and stretch as it stops.
        if bar < 9:
            rails.rows(bar, 'joint: 7.4.......6.4...' if bar % 2 else 'joint: ......7.4.......', dict(joint=lambda rng, v: p.joint(rng, v)*1.1))
        elif tunnel:
            pattern = ('joint: 7.4...6.4...7.4.', 'joint: ..6.4...7.4...6.')[bar % 2]
            rails.rows(bar, pattern, dict(joint=lambda rng, v: p.joint(rng, v)*1.2))
        elif bar < 59:
            rails.rows(bar, ('joint: ...4.3.......4.3', 'joint: ......4.3.......')[bar % 2], dict(joint=lambda rng, v: p.joint(rng, v)*.8))
        elif bar == 60:
            rails.rows(bar, 'joint: 6.4.........5.3.', dict(joint=lambda rng, v: p.joint(rng, v)))
        kit = dict(kick=lambda rng, v: p.thump(rng, v)*1.1, tick=lambda rng, v: p.hit(rng, 'hat', 'HitC_v[12]', v, .07)*.22, open=lambda rng, v: p.hit(rng, 'hat', 'HitLoose', v, .22)*.16,
                   clap=lambda rng, v: p.pad(p.band.snare(rng, .7*v))*.38, wood=lambda rng, v: p.chime(rng, 88+int(rng.integers(2))*5, v, .035)*.5, crash=lambda rng, v: p.hit(rng, 'ride', 'hit_mp1', v, 3)*.12, shake=lambda rng, v: p.hit(rng, 'shaker', 'Double_', v, .12)*.18)
        rows = []
        if 9 <= bar < 33 or full or 57 <= bar < 59:
            rows.append('kick: 8...8...8...8...' if bar % 8 else 'kick: 8...8...8.......')
        if 13 <= bar < 33 or full or 57 <= bar < 59:
            rows.append('tick: 3.5.3.5.3.5.3.53' if bar % 2 else 'tick: 3.5.325.3.5.3.5.')
        if 17 <= bar < 33 or full:
            rows.append('clap: ....6.......6...' if bar % 8 else 'clap: ....6.......6.45')
            rows.append(('wood: ...4..3....4....', 'wood: ......4..3....43')[bar % 2])
        if 25 <= bar < 33 or full:
            rows.append('open: ..4...4...4...4.')
        if full:
            rows.append('shake: 3243324332433243')
        if 37 <= bar < 41:
            rows.append(('shake: 2132213221322132', 'shake: 3243324334453456')[bar % 2 == 0])
            if bar == 40:
                rows.append('clap: ........3.4.5.67')
        if bar in (17, 25, 41, 49, 57):
            rows.append('crash: 5...............')
        if rows:
            drums.rows(bar, '\n'.join(rows), kit)
        if full or 25 <= bar < 33:
            # Small glass notes on the offbeats, an echo of the platform chime.
            names = [n for n in CELL[chord].split()]
            glass.line(bar, f"r:.75 {names[1]}:.25 r:1.25 {names[2]}:.25 r:.75 {names[5]}:.25 r:.5" if bar % 2 else f"r:1.25 {names[2]}:.25 r:1.75 {names[4]}:.25 r:.5",
                       lambda rng, k, hold, v: p.sample(rng, 'glock', k+24, .8, v, 'soft', release=.4), (.45, .5))
    kicks = [n[1]+song.origin for n in song.log if n[0] == 'drums:kick']
    return song, dict(hall=(40, 2.4, 1.3, 4800), wetness=.55, ducks=kicks, drive=1.8, tone=[(300, -2.5, 1.6), (3000, 1.5, 2), (8000, 6, 2)],
                      ride=[(1, 2), (5, 1), (9, 0), (17, 0), (32, .5), (33, -1.5), (37, -1), (40.9, 0), (41, 1.5), (56, 2), (57, 0), (62, -2)])
