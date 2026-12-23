"""Virroitin: 48 written bars of tram funk in E, lifted to F sharp for the landing. Twelve of them play twice.

The hook is the game's opening call, A-D-E-B-A, pushed across the beat. One bar is 112 picture frames.
Steps are sixteenths, 0 to 15. Melodic tokens read step:pitch[+pitch]:length:touch[:f], where f is a brass fall,
/ after a pitch slides into it and x is a dead note. Drum rows hold one velocity digit a step.
"""
import csv
import zlib
from pathlib import Path
import band
import tram
from band import RATE, np, studio

BEAT = RATE*28//60
STEP = BEAT//4
BAR = BEAT*4
WRITTEN = 48
REPEATS = ((7, 10), (11, 14), (24, 24), (33, 34), (39, 42))  # These bars play twice: the tour, the dive, the stations and the finale.
BARS = WRITTEN+sum(last-first+1 for first, last in REPEATS)
LENGTH = BAR*BARS
STEMS = ('drums', 'bass', 'harmony', 'lead', 'effects')
CUES = Path(__file__).with_name('cues.tsv')
SWING = .15  # Fraction of a step by which every second sixteenth lags: 57.5 per cent.
STRAIGHT = {28, 29}  # The curling match is refereed without swing.
LIFT = {44, 45, 46, 47}  # Up a whole tone after the landing.
KEYS = studio.pitch


def place(bar, step=0., swing=SWING):
    """Sample position of a step in a bar, both as printed in the score."""
    step = float(step)
    pair, within = divmod(step, 2)
    lag = swing*(within if within < 1 else 2-within) if bar not in STRAIGHT else 0
    return round((bar-1)*BAR + (pair*2+within+lag)*STEP)


def played(at):
    """Where a written sample position sounds: once, or twice inside a repeat."""
    bar, shift = at//BAR+1, 0
    for first, last in REPEATS:
        again = (last-first+1)*BAR
        if first <= bar <= last:
            return [at+shift, at+shift+again]
        shift += again if bar > last else 0
    return [at+shift]


def written(bar):
    """The written bar that sounds in a bar of the film."""
    for first, last in REPEATS:
        if bar > last:
            bar -= last-first+1
    return bar


class Stem:
    def __init__(self, name):
        self.rng = np.random.default_rng(zlib.crc32(name.encode()))
        self.dry = np.zeros((LENGTH, 2))
        self.send = np.zeros((LENGTH, 2))

    def add(self, at, y, gain=1., pan=0., wet=0., loose=0.):
        """loose is timing spread in milliseconds."""
        lean = round(np.clip(self.rng.normal(0, loose), -2*loose, 2*loose)*RATE/1000)
        if y.ndim == 1:
            y = y[:, None]
        y = y*gain*np.sqrt([1-pan, 1+pan])
        # No player may start or stop on a step in the waveform.
        y[:16] *= np.linspace(0, 1, 16)[:, None]
        y[-96:] *= np.linspace(1, 0, 96)[:, None]
        for start in played(at):
            start = max(0, start+lean)
            part = y[:LENGTH-start]
            self.dry[start:start+len(part)] += part
            if wet:
                self.send[start:start+len(part)] += part*wet


def tokens(line, bar):
    for token in line.split():
        step, names, length, touch, *mark = token.split(':')
        up = 2 if bar in LIFT else 0
        keys = [] if names == 'x' else [KEYS(n.rstrip('/'))+up for n in names.split('+')]
        yield float(step), keys, float(length)*STEP/RATE, int(touch)/100, mark == ['f'], '/' in names


# Drums. k kick, s snare and claps, h hat, o open hat, t shaker, r rim, j rail joint, c points.

A = dict(k='9..3..7.8.4..6..', s='..1.9..3.2.19..2', h='7364736473647354', o='..............5.', t='3525352535253525')
B = dict(k='9..5..7.8..6..5.', s='.1..9..3.3..9.23', h='7364736373647364', o='......5.........', t='3525352535253525')
FLOOR = dict(k='9..38...9.4.8.6.', s='..1.9..3.2.29..3', h='6365636563656365', o='..7...7...7...7.', t='4536453645364536')
FLOOR2 = dict(k='9...8.5.9..58...', s='.2..9.13.3..9.34', h='6365636563656365', o='..7...7...7...7.', t='4536453645364536')
DIVE = dict(k='9...9...9...9..4', s='....7..1.2..7...', o='..6...6...6...6.', c='...4..3....4..5.', j='6.5.......6.5...')
HALF = dict(k='8.....3...5.....', s='..1....28..1...1', h='4243424342434243', c='......3.......4.')

RIG = {
    2: dict(j='8.6.......7.5...'),
    3: dict(j='8.6..5....7.5...', c='....5......4..6.'),
    4: dict(k='7.......7.......', j='..6..5....7.5...', c='....7..3...47.3.', t='..2...2...3...3.'),
    5: dict(k='8...8...8...8..5', j='..6..5....7.5...', c='....8..4...48.4.', t='2324232423242324', r='...4..5....4..5.'),
    6: dict(k='8...8...8.8.8...', j='7.6.7.6.7776....', c='....8..4....88..', t='2435243524353...', s='..1.2.3.34566...'),
    7: A, 8: B, 9: A, 10: B | dict(s='..1.9..3.3..9945'),
    11: A, 12: B, 13: A, 14: B, 15: A,
    16: dict(k='9..5..7.8.......', s='..1.9..3.4.689.9', h='7364736473......', j='............7.7.'),
    # Building site: the kit arrives one beat at a time.
    17: dict(k='9...9...9...9...', j='....7.5.7.5.7.5.', r='........6..5.6..', h='............6365'),
    18: dict(k='9...9...9...9..4', j='..5...5...5...5.', r='...5..5....5..6.', h='6364636463646364'),
    19: dict(k='9...9...9...9..4', s='....6.......6..2', r='...5..5....5..6.', h='6364636463646364', t='2535253525352535'),
    20: dict(k='9...9...9...9..4', s='....8..2.2..8..3', o='..5...5...5...5.', h='6364636463646364', t='2535253525352535'),
    21: FLOOR, 22: dict(k='9...9...9.9.99..', s='..2.9..39.5.9999', h='6365636563......', o='..7...7...7.....'),
    23: dict(k='9...9...9...9..4', j='6.5.......6.5...', c='...4..3....4..5.'),
    24: DIVE, 25: DIVE, 26: DIVE | dict(s='....7..1.2..7.45', t='2323232323232323'),
    27: dict(k='9...9...9.......', s='....8..2.58.....', o='..6...6.........', c='...4..3.........'),
    28: dict(r='6..5..6...5..5..'), 29: dict(r='6..5..6...5..555'),
    30: dict(k='9..5..7.8.......', s='....9..3.3.689.9', h='7364736473......', o='..............7.'),
    31: HALF, 32: HALF, 33: HALF, 34: HALF | dict(k='8.....3...5..5..', s='..1....28..1..34'),
    35: HALF | dict(t='2424242424242424'), 36: HALF | dict(k='8..4..5...6..5..', t='3535353535353535'),
    37: dict(k='8...8...8...8...', s='4...4...5.4.5.4.', t='3535353535353535', h='5354535453545354'),
    38: dict(k='8...8...9.9.9...', s='6.5.6.5.67676...', t='4646464646465...'),
    39: FLOOR, 40: FLOOR2, 41: FLOOR, 42: dict(k='9...8.5.9..58...', s='.2..9.13.3..9799', h='6365636563656...', o='..7...7...7.....'),
    43: {}, 44: FLOOR, 45: FLOOR2, 46: dict(k='9...8.5.9.9.9.9.', s='.2..9.137.7899.9', h='63656365........', o='..7...7.........'),
    47: dict(k='9...............'),
}
CRASH = {7: .8, 11: .5, 15: .5, 17: .4, 21: .55, 23: .45, 30: .6, 31: .4, 39: 1, 41: .6, 44: 1, 46: .5, 47: 1}
TOMS = {10: '13:D3:1:62 14:B2:1:72 15:G2:1:80', 16: '11:E3:1:75 12:D3:1:80 13:B2:1:84 14:A2:1:90 15:E2:1:95',
        22: '11:E3:1:70 13:B2:1:85 15:E2:1:92', 27: '9:D3:1:60 10:A2:1:72', 30: '12:D3:1:80 13:B2:1:80 15:E2:1:92',
        34: '13:B2:1:58 15:E2:1:66', 42: '12:E3:1:80 13:D3:1:85 14:B2:1:90 15:E2:1:96',
        46: '9:E3:1:80 11:D3:1:85 12:B2:1:88 13:B2:1:80 14:A2:1:94 15:E2:1:98'}


def kicks():
    return [(at, int(v)/9) for bar, rows in RIG.items()
            for step, v in enumerate(rows.get('k', '')) if v != '.' for at in played(place(bar, step))]


def drums():
    stem = Stem('drums')
    rng = stem.rng
    for bar, rows in RIG.items():
        for row, line in rows.items():
            assert len(line) == 16, (bar, row)
            for step, digit in enumerate(line):
                if digit == '.':
                    continue
                v = np.clip(int(digit)/9*rng.uniform(.93, 1.05), 0, 1)
                at = place(bar, step)
                # The kick and backbeat hold the edit grid to the sample. Everyone else leans.
                if row == 'k':
                    stem.add(at, band.kick(rng, v), .94)
                elif row == 's':
                    firm = step % 4 == 0 and v > .7
                    stem.add(at, band.snare(rng, v), .74, .04, .1, 0 if firm else 2.4)
                elif row == 'h':
                    stem.add(at, band.hat(rng, v, .03 if step % 2 else .022), .25, .3, .02, 1.7)
                elif row == 'o':
                    stem.add(at, band.hat(rng, v, .16), .24, .24, .04, 1.4)
                elif row == 't':
                    stem.add(at, band.shaker(rng, v), .3, -.42, .03, 2.6)
                elif row == 'r':
                    stem.add(at, tram.layer((0, .5*tram.chime(rng, 78 if step % 8 else 83, v, .13)), (0, tram.points(rng, v))), .42, -.25, .12, 1.8)
                elif row == 'j':
                    stem.add(at, tram.joint(rng, v), .58, .3 if step % 4 else -.3, .1, 1.2)
                elif row == 'c':
                    stem.add(at, tram.points(rng, v), .4, -.5 if step % 8 > 3 else .5, .14, 1.4)
    for bar, line in TOMS.items():
        for step, (key,), _, v, *_ in tokens(line, bar):
            stem.add(place(bar, step), band.tom(rng, key-(2 if bar in LIFT else 0), v), .66, (key-45)*.05, .12, 1.5)
    for bar, v in CRASH.items():
        stem.add(place(bar), band.crash(rng, 1., 1.3 if bar == 47 else .62), .3*v, -.1, .1)
    return stem


# Bass. The even bars answer the odd ones, and each root change is approached by step.

LOW = {
    'E1': '0:E1:1.6:98 2:x:1:40 3:E2:.6:88 5:D2:.7:68 6:E2:1.3:86 8:x:1:48 10:G1:1:84 11:A1:.7:68 12:B1:1.3:92 14:D2:.7:86 15:D#2:.6:60',
    'E2': '0:E1:2.4:96 3:E1:.5:55 4:x:1:44 6:E2:.6:90 7:D2:.6:64 8:B1:1.4:86 10:A1:.8:80 11:x:1:46 12:G1:1.2:88 14:G#1/:1.5:84',
    'A1': '0:A1:1.7:96 2:x:1:42 3:A2:.5:90 5:G2:.6:66 6:A2:1:84 8:C#2:1.4:88 10:E2:.8:78 11:x:1:46 12:F#2:1.2:88 14:G2:.6:82 15:D#2:.7:64',
    'A2': '0:A1:2.2:94 3:A1:.5:54 5:x:1:44 6:G2:.6:88 7:A2:.6:70 8:E2:1.3:84 10:C#2:.8:76 12:A1:1.1:90 13:x:1:40 14:B1:.7:80 15:D#2:.7:66',
    'G': '0:G1:1.6:96 3:G2:.5:86 4:x:1:42 6:D2:1:80 8:A1:1.6:92 10:x:1:42 11:A2:.5:88 12:G2:.8:78 14:E2/:.9:82 15:D#2:.6:62',
    'C': '0:C2:2.2:94 3:C3:.5:86 5:x:1:42 6:B2:.6:70 7:G2:.7:76 8:E2:1.4:86 10:G2:.8:76 11:x:1:42 12:A2:1.1:88 14:C#2:1.4:82',
    'D': '0:D2:1.7:94 3:D3:.5:86 5:C2:.6:62 6:D2:1:82 8:B1:1.6:92 10:x:1:42 11:B2:.5:88 12:A2:.7:78 13:F#2:.7:76 14:D#2:1.6:86',
    'riff': '0:E1:1.2:98 2:E2:.5:86 3:G1:1:86 5:A1:.8:80 6:A#1:.7:78 7:B1:1.2:90 9:x:1:50 10:B1:.6:86 11:D2:.6:84 12:E2:.7:90 13:D2:.7:80 14:B1:.7:84 15:G1:.7:78',
    'site': '0:E1:1.5:92 3:E2:.5:82 6:D2:.7:78 7:E2:.7:72 10:B1:.8:80 12:G1:1.2:86 14:A1:.7:78 15:B1:.7:72',
    'F1': '0:B1:1.6:96 3:B2:.5:88 4:x:1:44 6:A2:.8:80 7:F#2:.6:72 8:D#2:1.4:90 10:F#2:.8:80 12:A2:1:88 14:B1:.8:84 15:D#2:.7:70',
}
BASS = {bar: LOW[name] for bar, name in {
    7: 'E1', 8: 'A1', 9: 'E2', 10: 'G', 11: 'E1', 12: 'A2', 13: 'C', 14: 'D', 15: 'E1', 16: 'riff', 18: 'site', 19: 'E2', 20: 'A1', 21: 'E1',
    39: 'E1', 40: 'A1', 41: 'C', 42: 'F1', 44: 'E1', 45: 'A2'}.items()}
BASS |= {
    22: '0:C2:1.4:92 2:C3:.5:84 4:D2:1.2:90 6:D3:.5:84 7:D#2:.6:70 8:E2:1.3:92 10:F#2:1.2:90 12:B1:1.6:98',
    28: '0:G1:5:58 8:D2:5:52', 29: '0:F#1:5:56 8:B1:4:54 14:D#2:1:50',
    30: '0:E1:1.2:98 2:E2:.5:88 3:G1:1:86 5:A1:.8:80 6:B1:1.1:88 8:D2:.6:88 9:x:1:50 10:E2:.8:92 12:D2:.6:84 13:B1:.6:84 15:D2/:.8:80',
    31: '0:C2:9:82 10:G1:4:70', 32: '0:C2:6:78 7:G2:.8:60 10:E2/:3:72 14:C2:1.6:66', 33: '0:B1:9:80 10:D2:4:70',
    34: '0:G1:6:80 7:D2:.8:62 10:B1:3:72 14:G#1/:1.6:70', 35: '0:A1:6:84 7:A2:.8:66 10:E2:3:74 14:G2:1.4:70',
    36: '0:A1:5:86 6:A2:.8:72 8:C2:3:80 12:E2:2:76 14:A1:1.4:74',
    37: '0:B1:1:84 2:B1:1:70 4:B1:1:86 6:B1:1:72 8:B1:1:88 10:B1:1:74 12:B1:1:88 14:A1:1:78',
    38: '0:B1:1:90 2:B1:1:78 4:B1:1:90 6:B1:1:80 8:B1:.8:92 9:B1:.6:80 10:B2:.8:92 11:B1:.6:80 12:D#2:1.4:96',
    43: '0:E1:1:96', 46: '0:C2:1.4:96 2:C3:.5:86 4:C2:.7:82 6:G2:.8:84 8:D2:.8:94 9:D3:.5:86 10:D2:.7:90 11:F#2:.7:84 12:B1:.8:92 13:A1:.6:86 14:B1:.6:90 15:D#2:.8:86',
    47: '0:E1:22:98',
}
# The dive runs on inverter pulses: root, octave, fifth and a flattened second when the platform nears.
PULSE = {4: '0:E1:1:50 8:E1:1:54', 5: '0:E1:.8:58 3:E1:.6:42 6:E1:.8:52 8:E1:.8:60 11:G1:.6:50 14:D2:.8:56',
         6: '0:E1:.8:66 2:E1:.6:48 4:G1:.8:60 6:A1:.8:62 8:A#1:.6:66 9:A#1:.5:56 10:B1:.7:70 11:B1:.6:74',
         17: '0:E1:1:52 4:E1:1:56 8:E1:1:60 12:E1:1:64'}
for bar, shape in {23: 'E E e E g E e E E E e E d E B E', 24: 'E E e E g E e E E E e E a E g E', 25: 'C C c C e C c C C C g C B B b B',
                   26: 'E E e E g E e E F F f F e F d F', 27: 'E E e E g E B B F# F# . . . . . .'}.items():
    names = {'E': 'E1', 'e': 'E2', 'g': 'G2', 'd': 'D2', 'a': 'A2', 'B': 'B1', 'b': 'B2', 'C': 'C2', 'c': 'C3', 'F': 'F1', 'f': 'F2', 'F#': 'F#1'}
    names |= {'e': 'E3'} if bar == 25 else {}
    PULSE[bar] = ' '.join(f'{i}:{names[n]}:{.62 if i % 2 else .8}:{(92,60,80,66)[i % 4]}' for i, n in enumerate(shape.split()) if n != '.')


def bass():
    stem = Stem('bass')
    rng = stem.rng
    for bar, line in BASS.items():
        for step, keys, hold, v, _, slide in tokens(line, bar):
            v = np.clip(v*rng.uniform(.95, 1.04), 0, 1)
            y = band.bass(rng, keys[0], hold, v, -3 if slide else 0) if keys else band.dead(rng, v)
            # Sit a few milliseconds behind the kick.
            stem.add(place(bar, step)+(150 if step % 4 else 60), y, .62, loose=1.6)
    for bar, line in PULSE.items():
        for step, keys, hold, v, *_ in tokens(line, bar):
            depth = (bar-23+step/16)/5
            cut = 330+190*np.sin(np.pi*(bar+step/16))**2 if bar < 23 else 260+1500*depth**1.4+240*np.sin(bar*2.1+step*.39)
            stem.add(place(bar, step), band.traction(rng, keys[0], hold, v, cut), .56, loose=1)
    return stem


# Harmony. Digits strike a chord for most of a step, - holds, x is a muted stroke.

CHORDS = {'Em': 'G3+B3+D4+F#4', 'A': 'G3+C#4+F#4+B4', 'G': 'F#3+A3+B3+D4', 'C': 'E3+G3+B3+D4', 'D': 'F#3+B3+D4+E4',
          'B': 'D#3+A3+D4+F#4', 'F': 'E3+A3+C4+E4', 'Am': 'G3+B3+C4+E4'}
# Chord symbols share the bar equally.
FORM = {7: 'Em', 8: 'A', 9: 'Em', 10: 'G A', 11: 'Em', 12: 'A', 13: 'C', 14: 'D B', 15: 'Em', 16: 'Em', 19: 'Em', 20: 'A', 21: 'Em', 22: 'C D Em B',
        23: 'Em', 24: 'Em', 25: 'C', 26: 'Em F', 27: 'Em', 30: 'Em', 35: 'Am', 36: 'Am', 37: 'B', 38: 'B', 39: 'Em', 40: 'A', 41: 'C', 42: 'B', 44: 'Em', 45: 'A', 46: 'C C D B'}
CLAV = ('7.x6.x7.x.5x7.6.', '6x.7.x6.7.x5.x73')
CHANK = ('x.x.8.xx.xx.8.x5', 'xx.x8.x6x.x.8xx.', 'x.8.x.8.x.8.x.8x')


def comp(stem, bar, line, chords, player, gain, **mix):
    changes = [[k+(2 if bar in LIFT else 0) for k in map(KEYS, CHORDS[name].split('+'))] for name in chords.split()]
    for step, mark in enumerate(line):
        if mark in '.-':
            continue
        held = len(line[step+1:])-len(line[step+1:].lstrip('-'))
        v = (.42 if mark == 'x' else int(mark)/9)*stem.rng.uniform(.9, 1.06)
        keys = changes[step*len(changes)//16]
        stem.add(place(bar, step), player(keys, (held+.72)*STEP/RATE, v, mark == 'x'), gain, loose=2.2, **mix)


def harmony():
    stem = Stem('harmony')
    rng = stem.rng
    for bar, chords in FORM.items():
        big = bar >= 39
        wah = {23: .05, 24: .12, 25: .22, 26: .38, 27: .5}.get(bar, .45+.3*np.sin(bar*1.7))
        if bar < 31 or big:
            line = CLAV[bar % 2]
            line = {16: '7.x6.x7.x.......', 19: '........7.x67x6.', 27: '7.x6.x7.x.......', 30: '7.x6.x7.x.......'}.get(bar, line)
            comp(stem, bar, line, chords, lambda keys, hold, v, muted: band.clav(rng, [k-12 for k in keys[:2]]+keys[2:3], hold*(.3 if muted else 1), v, wah),
                 .31, pan=-.45, wet=.05)
        if bar not in (16, 27, 30) and (bar < 23 or big):
            line = CHANK[2] if bar in (21, 22) or big and bar % 2 == 0 else CHANK[bar % 2]
            comp(stem, bar, line, chords, lambda keys, hold, v, muted: band.guitar(rng, [k+12 for k in keys[1:]], hold, v, muted), .36, pan=.3, wet=.08)
        if bar in (20, 21, 22) or big:
            line = {20: '6---..6-..6---..', 21: '7--..7-...7---..', 22: '7--..7-.7-7-77..', 46: '7---..7-7---7-7-'}.get(bar, '7--..7-...7---..')
            comp(stem, bar, line, chords, lambda keys, hold, v, muted: band.organ(rng, keys, hold, v), .15, wet=.1)
    # Pads from the title's own strings: an unresolved call in the wire, tunnel air, wet streets.
    for bar, beats, notes, v in [
            (1, 9, 'E2+B2', .5), (1, 8.4, 'F#4', .22), (3, 8.6, 'E2+B2+D4', .5), (3, 8, 'A4', .24), (5, 7, 'E2+B2+D4+F#4', .62), (5, 6.6, 'B4', .34),
            (23, 8, 'E2+B2', .5), (25, 4, 'C2+G2+E3', .5), (26, 6, 'E2+B2+F3', .5),
            (31, 8, 'C3+G3+E4', .56), (33, 4, 'B2+G3+D4', .56), (34, 4, 'G2+D3+B3', .56), (35, 8, 'A2+E3+C4', .62), (37, 7, 'B2+E3+A3+F#4', .74),
            (47, 7, 'E2+B2+G#3+F#4', .6), (47, 7, 'B3+E4', .4)]:
        for key in (KEYS(n)+(2 if bar in LIFT else 0) for n in notes.split('+')):
            for part, pan in (('a', .45), ('s', -.45)):
                y = band.ensemble(rng, key, beats*BEAT/RATE*.93, v, part)
                stem.add(place(bar), y, .17 if part == 's' else .23, pan, .3)
    # The curling match has hold music.
    for bar, line in {28: '0:B3+D4+F#4:1.2:50 4:B3+D4+F#4:.8:38 6:B3+D4+F#4:.8:44 10:B3+D4+E4:.8:42 14:B3+D4+E4:.8:36',
                      29: '0:A3+C#4+E4:1.2:50 4:A3+C#4+E4:.8:38 6:A3+C#4+E4:.8:44 10:A3+D#4+F#4:.8:46 14:A3+D#4+F#4:.8:40'}.items():
        for step, keys, hold, v, *_ in tokens(line, bar):
            stem.add(place(bar, step), band.organ(rng, keys, hold, v), .26, wet=.04, loose=1)
    # String machine: long lines over the last city bars and the finale.
    for bar, line in {21: '0:B4+E5:15:52', 22: '0:D5+F#5:7:58 8:E5+G5:2:62 10:F#5+A5:2:66 12:B5:2.4:72', 37: '0:A4+B4:15:44', 38: '0:B4+D#5:7:54 8:D5+F#5:4:62 12:F#5+A5:1.4:70',
                      39: '0:B4+D5:11:60 12:F#5:2:62 14:G5:2:64', 40: '0:F#5+C#5:14:62 14:E5:2:58', 41: '0:E5+G5:7:62 8:F#5+A5:7:66', 42: '0:A5+D#5:11:68 12:F#5:1:62 13:G5:1:64 14:A5:1:68 15:B5:1:70',
                      44: '0:B5+F#5:7:68 8:D5+B5:7:64', 45: '0:C#6+F#5:12:68 12:B5:2:64 14:A5:2:64', 46: '0:G5+B5:7:70 8:F#5+A5:3.6:72 12:D#5+B5:3.6:76', 47: '0:G#5+B5:14:66'}.items():
        for step, keys, hold, v, *_ in tokens(line, bar):
            stem.add(place(bar, step), band.strings(rng, keys, hold, v), .15, wet=.2, loose=2)
    return stem


# Lead: brass, talking synth, bells and lamps. The first four bars of BRASS carry the hook's answers.

BRASS = {
    7: '0:B3+D4+F#4+B4:1.6:98 6:B3+D4+F#4+A4:.8:86 14:D4+F#4+A4+D5:1:88', 8: '0:C#4+F#4+B4:2:94:f 10:E4+G4+C#5:.7:78 11:E4+G4+C#5:.8:92',
    9: '8:D4+F#4+B4:.7:74 14:D4+F#4+A4:1:82', 10: '6:D4+F#4+A4:.8:84 12:E4+G4+B4:.7:84 13:E4+G4+B4:.7:78 14:F#4+A4+D5:1.9:96:f',
    11: '0:B3+D4+F#4+B4:1.4:96 3:B3+D4+F#4+A4:.8:86 10:D4+F#4+A4+D5:1:86', 12: '6:E4+G4+C#5:.7:82 7:E4+G4+C#5:.7:74 8:F#4+B4+E5:3:94:f',
    13: '6:D4+G4+B4:1:80 12:E4+G4+B4:.8:86 14:E4+A4+C5:1:88', 14: '0:F#4+A4+D5:1.2:90 8:D#4+A4+D5:1.3:92 11:D#4+A4+D5:.7:80 14:D#4+F#4+B4:1:96',
    15: '0:B3+D4+F#4+B4:1.6:98 6:B3+D4+F#4+A4:.8:86 12:D4+F#4+A4+D5:.7:86 14:E4+F#4+B4+E5:1:94',
    16: '0:E4+G4+B4+E5:1:98 3:D4+G4+B4:.8:86 7:E4+A4+C#5:.8:88 10:E4+A#4+D5:.7:90 12:D#4+A4+D5+F#5:3.4:100:f',
    21: '0:B3+D4+F#4+B4:1.6:88 6:B3+D4+F#4+A4:.8:84 14:D4+F#4+A4+D5:1:88', 22: '0:C4+E4+G4:3:76 4:D4+F#4+A4:3:82 8:E4+G4+B4:1.6:88 10:F#4+A4+C#5:1.6:92 12:D#4+A4+D5+F#5:1.6:100',
    23: '0:E2+B2+E3:5:84:f', 25: '0:C3+G3+E4:5:76:f', 26: '8:F3+C4+E4:5:84:f', 27: '0:E3+B3+D4:1:88 3:E3+B3+D4:.7:78 6:F3+C4+E4:.8:92 8:F#3+C4+E4+A4:1.5:98:f',
    30: '0:B3+D4+F#4+B4:1.2:98 3:B3+D4+F#4+A4:.8:86 6:C4+E4+G4+C5:.8:88 10:D4+F#4+A4+D5:1:90 12:E4+G4+B4+E5:3:96:f',
    37: '0:B2+F#3+A3:14:44', 38: '0:D#3+A3+F#4:7:62 8:F#3+A3+D#4+B4:3:82 12:D#4+A4+D5+F#5:1.5:98',
    43: '0:B3+D4+F#4+B4+E5:1:100', 47: '0:E4+G#4+B4+F#5:13:100',
}
HERO = {0: '0:A4+D5+F#5:2.4:92 3:D5+F#5:2:92 6:E5+B4+G4:4.6:100 12:B4+F#4+D4:1.5:88 14:A4+E4+C#4:1.9:94',
        1: '4:F#4+C#4:.8:78 6:G4+C#4+E4:.8:82 7:F#4+C#4:1.6:84 10:E4+C#4+G3:2.4:90 14:B4+G4:.8:80 15:D5+B4:.8:84',
        2: '0:A4+E4+C4:2.4:92 3:D5+B4+G4:2:94 6:E5+B4+G4:3:98 10:G5+D5+B4:1.6:94 12:F#5+D5+A4:1.7:94 14:E5+B4+F#4:1.8:92',
        3: '0:F#5+D5+A4:1.6:96 3:E5+B4:.8:86 6:D#5+A4+F#4:4:94:f 12:B4+F#4+D#4:.8:88 14:D#5+A4+F#4:1.6:98'}
BRASS |= {39: HERO[0], 40: HERO[1], 41: HERO[2], 42: HERO[3], 44: HERO[0], 45: HERO[1].replace('10:E4+C#4+G3:2.4:90', '10:E5+C#5+G4:3:98:f'),
          46: '0:A4+E4+C4:1.8:96 2:D5+B4+G4:1.6:96 4:E5+B4+G4:3:100 8:A4+F#4+D4:1.4:94 10:B4+F#4+D4:1.4:96 12:D#5+B4+A4:1:100 14:F#5+D#5+B4:1.7:100'}
TALK = {
    9: '0:A4:2.6:80 3:D5:2.4:84 6:E5:5:94 12:B4:1.5:76 14:A4:3.4:86', 10: '4:F#4:.8:66 6:G4:.8:72 7:F#4:1.8:78 10:E4:2.6:80 14:B4:.8:70 15:D5:.8:74',
    11: '0:E5:1.8:86 4:D5:.7:66 5:E5:.7:70 6:G5:2:88 9:E5:.7:74 10:D5:.8:78 12:B4:2.6:82', 12: '2:A4:.8:68 3:B4:.8:72 4:C#5:1.7:80 10:B4:.7:72 11:A4:.8:74 13:F#4:.7:70 14:E4:1.6:78',
    13: '0:A4:2.6:84 3:D5:2.4:86 6:E5:3:92 10:G5:1.6:88 12:F#5:1.7:88 14:E5:1.8:86', 14: '0:D5:2.4:88 3:B4:1.6:78 6:A4:.8:74 8:B4:5:90 14:D5:.8:78 15:D#5:.8:80',
    15: '0:E5:4:92 6:D5:.8:74 7:E5:.8:78 9:G5:1.4:86 11:E5:.7:76 12:D5:1:80 14:B4:1.5:80',
    21: '8:A4:.8:74 9:D5:.8:78 10:E5:2.6:86 13:B4:.8:74 14:A4:1.6:78', 22: '0:E4:1.5:74 2:G4:1.5:76 4:A4:1.5:80 6:B4:1.5:82 8:D5:1.5:86 10:E5:1.5:90 12:F#5:1.6:96',
    40: '8:E5:.8:76 9:G5:.8:80 10:A5:2:88 12:B5:1.6:88 14:G5:1.5:82', 42: '8:F#5:.7:78 9:A5:.7:82 10:B5:3:92', 45: '4:E5:.8:78 5:G5:.8:80 6:A5:1.6:88 8:B5:3:92', 46: '8:F#5:.8:84 9:A5:.8:86 10:B5:1.6:90 12:D#6:3:96',
}
# Augmented, an octave down: the hook as something the tunnel is humming.
UNDER = {24: '0:A3:5:66 6:D4:5:68 12:E4:7:74', 25: '4:B3:7:68 12:A3:10:66', 26: '8:F4:7:74', 27: '0:E4:5:74'}
# Twenty-four lamps, one a beat, then the row runs away from the camera.
LAMPS = ('A4 D5 E5 B4 A4 B4 E5 G5 A4 D5 E5 B5 A5 G5 E5 D5 C5 E5 A5 B5 C6 B5 G5 E5'.split())
RUN = {37: ('0 2 4 6 8 10 12 14', 'B4 E5 F#5 A5 B4 F#5 A5 B5'), 38: ('0 1 2 3 4 5 6 7 8 9 10 11 12', 'B4 D#5 F#5 A5 D#5 F#5 A5 B5 F#5 A5 B5 D#6 F#6')}
BELLS = {3: '0:A4:4:42 6:D5:4:44', 4: '0:E5:8:50', 5: '0:A4:4:52 6:D5:4:54 12:E5:4:60', 6: '2:B4:4:58 8:A4:4:64',
         20: '0:E5:1:40 6:B4:1:36 12:A4:1:38', 21: '0:B5:1:42', 39: '0:E5:2:50', 41: '0:E5:2:46', 44: '0:E5:2:56', 46: '0:G5:2:44 8:A5:2:46 12:B5:2:52'}


def lead():
    stem = Stem('lead')
    rng = stem.rng
    for bar, line in BRASS.items():
        for step, keys, hold, v, fall, _ in tokens(line, bar):
            v = np.clip(v*rng.uniform(.96, 1.03), 0, 1)
            low = keys[0] < 55
            stem.add(place(bar, step), band.brass(rng, keys, hold, v, fall), .36 if low else .33, wet=.14, loose=0 if step == 0 else 1.8)
    for table, gain, wet in ((TALK, .2, .12), (UNDER, .22, .3)):
        for bar, line in table.items():
            before = None
            for step, (key,), hold, v, *_ in tokens(line, bar):
                y = band.lead(rng, key, hold, v*rng.uniform(.96, 1.03), before)
                stem.add(place(bar, step)+90, y, gain, .08, wet, 1.6)
                if wet < .2:
                    stem.add(place(bar, step)+3*STEP, y, gain*.16, -.55, .2)
                before = key
    lamps = [(31+i//4, i % 4*4, note, .62+.1*(i % 4 == 0)) for i, note in enumerate(LAMPS)]
    lamps += [(bar, float(s), n, .56+.02*float(s)) for bar, (steps, names) in RUN.items() for s, n in zip(steps.split(), names.split())]
    for i, (bar, step, note, v) in enumerate(lamps):
        key = KEYS(note)
        side = -.6 if i % 2 else .6
        y = band.ensemble(rng, key, 1.1 if bar < 37 else .35, v, 'k')
        glass = tram.bell(rng, key+12, .5)*v*.12
        stem.add(place(bar, step), y, .42, side, .3)
        stem.add(place(bar, step), glass, .5, side, .3)
        for n, level in ((1, .36), (2, .17), (3, .08)) if bar < 37 else ():
            stem.add(place(bar, step)+3*n*STEP, y, .42*level, side*(-1)**n*.9, .3)
    for bar, line in BELLS.items():
        for step, (key,), hold, v, *_ in tokens(line, bar):
            stem.add(place(bar, step), tram.bell(rng, key, 1.2 if bar < 7 else .6), .34*v, .15, .3)
    # Deadpan: the same call, plucked in even eighths while an official sweeps.
    for bar, line in {28: '0:A4:1.6:52 2:D5:1.6:52 4:E5:3:56 8:B4:1.6:50 10:A4:3:52', 29: '0:A4:1.6:52 2:C#5:1.6:52 4:E5:3:56 8:D#5:1.6:52 10:B4:1.6:52 12:A4:1.6:48'}.items():
        for step, (key,), hold, v, *_ in tokens(line, bar):
            stem.add(place(bar, step), band.ensemble(rng, key, hold, v, 'k'), .62, .2, .1)
    return stem


def cues():
    """Rows of the effects table with absolute sample positions."""
    with CUES.open(newline='') as f:
        rows = list(csv.DictReader(f, delimiter='\t'))
    for row in rows:
        at = ((int(row['bar'])-1)*4 + float(row['beat'])-1)*BEAT
        yield dict(row, at=round(at), seconds=float(row['beats'])*BEAT/RATE, frame=played(round(at))[0]/800)


def effects():
    stem = Stem('effects')
    for i, row in enumerate(cues()):
        # Seed by occurrence so moving one cue leaves every other cue's sound alone.
        y = tram.EFFECTS[row['sound']](np.random.default_rng([7, i]), row['seconds'])
        stem.add(row['at'], y/np.abs(y).max(), 10**(float(row['db'])/20), float(row['pan']), float(row['wet']))
    return stem


PLAYERS = dict(drums=drums, bass=bass, harmony=harmony, lead=lead, effects=effects)
