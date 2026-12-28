"""Vuoroväli, the music of the trailer: 53 bars of broken beat in G minor, 99 seconds on the picture's grid.

.venv/bin/python media/film/next/vuorovali.py [cut short]
cut is the whole piece, with strings and an octave bass in the finale, and short its 30-second cut.
A bar is 112 frames at 60 fps. The last bar leads into the first, so that the film can loop.
"""
import json
import multiprocessing
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'virroitin'))
import score
import band
import mix
import tram
from band import RATE, np
from score import BEAT, KEYS, STEP, Stem, place, tokens

OUT = band.ROOT/'.local/trailer/next/music'
# The bikes take six bars between the station grid and the pantograph.
RIDES = ['rack', 'wheel', 'park', 'snow', 'lights', 'cross']
FILM = [*range(1, 16), 'floor', *range(16, 28), *RIDES, *range(28, 44), 'flight', 44, 45]
# The bars of the short cut: map, drop, the tune, ticket, finale, landing. Letters are bars of its own.
SHORT = [1, 2, 3, 4, 5, 6, 8, 11, 18, 'wind', 35, 36, 39, 40, 'up', 'home']
CHORDS = {'Gm': 'F3+Bb3+D4+G4', 'Eb': 'G3+Bb3+D4+Eb4', 'F': 'F3+A3+C4+G4', 'D': 'F#3+A3+C4+Eb4', 'Cm': 'G3+Bb3+C4+Eb4', 'Bb': 'F3+Bb3+C4+D4'}
CHORDS = {name: [KEYS(k) for k in notes.split('+')] for name, notes in CHORDS.items()}
# One entry a bar; a space shares the bar.
FORM = dict(enumerate('Gm|Gm|Gm|Gm|Gm|Eb|D|Gm|Gm|Eb|F D|Cm|Eb D|Gm|Gm|Gm|Gm|Gm|Gm|D|Gm Bb|Cm F|Eb Bb|Cm D|Eb|Eb F|Gm D|Gm|Eb|Cm D|Gm|Eb|Cm|D|Gm|Gm|Eb|Cm|Gm|Eb D|Gm|Eb F|Gm|Gm|Gm'.split('|'), 1))
FORM |= {'floor': 'Eb', 'flight': 'Eb F', 'wind': 'D', 'up': 'Gm', 'home': 'Gm'}

BREAK = dict(k='9..7..6...9..5..', s='....9..3.2..9..2', h='7355735573557355', o='..............7.', c='......5......4..')
BREAK2 = dict(k='9..7..6.7.9...7.', s='....9..3.2..9.46', h='7355735573557355', o='......7.......7.', j='............6.6.')
FILL = dict(k='9..7..6.9.9.9.9.', s='....9..3.5579999', h='73557355........')
SHAKE = dict(t='4536453645364536')
FULL, FULL2 = BREAK | SHAKE | dict(o='..7...7...7...7.'), BREAK2 | SHAKE | dict(o='..7...7...7...7.')
RAIL = dict(j='8.6.......7.5...')
HALF = dict(k='8.....3...5.....', s='..1....28..1...1', h='4243424342434243', c='......3.......4.')
RIG = {
    1: RAIL, 2: RAIL | dict(k='6...6...6...6...', c='....4......3..5.'), 3: RAIL | dict(k='7...7...7...7...', c='....5..4...45.4.', t='2324232423242324'),
    4: dict(k='8...8...8.8.8...', j='7.6.7.6.7776....', s='..1.2.3.445667..', t='2435243524353...'),
    5: BREAK, 6: BREAK2, 7: dict(k='9.....9.9...9.9.', s='....9.......9.79', j='6.6.6.6.6.6.6.6.', h='5353535353535353'),
    8: BREAK, 9: BREAK2, 10: BREAK, 11: FILL, 12: BREAK2, 13: FILL,
    14: RAIL, 15: RAIL | dict(c='....4......3..5.'), 'floor': RAIL | dict(t='1...2...1...2...'), 16: RAIL, 17: RAIL | dict(c='....5..4...4....', s='............4567'),
    18: dict(k='9..7..6...9.....', s='....9..3.2......', h='735573557355....'), 20: dict(k='............9.9.', s='............7899'),
    21: BREAK, 22: BREAK2, 23: BREAK, 24: FILL, 25: BREAK | dict(s='....9.......9...'), 26: FULL, 27: FULL2 | dict(s='....9..3.5.79999'),
    28: HALF, 29: HALF, 30: HALF | dict(s='..1....28..1.234'),
    31: dict(k='8...8...8...8...', r='...5..5....5..6.', h='4343434343434343'), 32: dict(k='8...8...8...8...', s='....6.......6...', r='...5..5....5..6.', h='5343534353435343'),
    33: dict(k='9...9...9...9...', s='....7..2.2..7..3', h='6354635463546354', o='..6...6...6...6.', t='4535453545354535'),
    34: dict(k='9...9...9.9.9...', s='4.4.5.5.667788..', t='4646464646464...', h='63646364636463..'),
    35: FULL, 36: FULL2, 37: FULL, 38: dict(k='9...9...9...9.7.', s='..2.9.2.2.4.9.99', h='7355735573557355', t='4536453645364536'), 39: FULL2, 40: FULL | dict(s='....9..3.5579999', o='..7...7.........'),
    41: dict(k='9...............', c='........4...3..5'), 42: dict(c='....5..4...45.45', j='....6.5...6.5.6.'),
    43: RAIL | dict(k='9...............'), 44: RAIL, 45: RAIL,
    'up': dict(k='9.......9.......', c='....5.45..6.4...'), 'home': RAIL,
    'flight': RAIL | dict(c='....5..4...4..5.', t='2324232423242324'),
}
CRASH = {5: 1, 8: .8, 18: .5, 21: .9, 25: .7, 28: .4, 35: 1, 39: .8, 41: 1, 43: .5, 'up': 1}
TOMS = {11: '10:D3:1:74 12:B2:1:84 13:A2:1:88 15:E2:1:95', 20: '12:D3:1:84 13:B2:1:88 14:A2:1:92 15:E2:1:96', 34: '10:D3:1:74 12:B2:1:86 13:A2:1:90', 40: '12:D3:1:84 13:B2:1:88 14:A2:1:92 15:E2:1:96'}
TOMS[13] = TOMS[24] = TOMS[11]

# Inverter pulses: R and r the root, O the octave, F the fifth, f the seventh, small letters softer.
WALK = 'Rr.RrO.RrR.FrO.f'
BASS = {bar: WALK for bar in (5, 6, 8, 9, 10, 11, 12, 13, 21, 22, 23, 24, 25, 26, 27, 35, 36, 37, 39, 40)}
BASS |= {1: 'r.r.r.r.r.r.r.r.', 2: 'r.r.r.r.r.r.r.r.', 3: 'r.rrr.rrr.rrr.rr', 4: 'R.rrR.rrRrRrRr..', 7: 'R.RrR.RrR.RrRrRr', 14: WALK, 15: WALK, 'floor': WALK, 16: WALK, 17: 'Rr.RrO.RrR.F....',
         18: 'Rr.RrO.RrR.F....', 20: '............R.Of', 28: 'R.....r...F.....', 29: 'R.....r...F.....', 30: 'R.....r.R...F.r.', 31: 'R.r.R.r.R.r.R.r.', 32: 'R.r.R.r.R.r.R.rr', 33: 'RrrrRrrrRrrrRrrr', 34: 'RrRrRrRrRrRrRr..',
         38: 'R.rOR.rOR.rOR.Of', 41: 'R...............', 42: '........r.r.r.r.', 43: 'R.r.r.r.r.r.r.r.', 44: 'r.r.r.r.r.r.r.r.', 45: 'r.r.r.r.r.r.r.r.', 'up': 'R.......R.r.r.r.', 'home': 'r.r.r.r.r.r.r.r.', 'flight': 'R.r.r.r.R.r.r.r.'}
# How bright the pulses are, 0 to 1.
OPEN = {1: .0, 2: .12, 3: .35, 4: .6, 7: .7, 14: .16, 15: .08, 'floor': .08, 16: .08, 17: .3, 28: .15, 29: .15, 30: .25, 31: .3, 32: .45, 33: .7, 34: .95, 42: .1, 43: .15, 44: .0, 45: .0, 'home': .0, 'up': .5, 'flight': .25}

STAB = '10:D5:.8:88 11:F5:.8:86 14:G5:1.4:96:f'
HOOK = {5: '0:G5:1.4:98 '+STAB, 6: '0:G4:.8:92 3:Bb4:.8:88 6:Eb5:1.4:94:f 14:Bb5:1.4:92', 7: '0:D4:3:98:f 6:Eb4:1.4:90 8:D4:3:98:f 14:F#4:1.4:92',
        8: STAB, 9: '0:G4:.8:92 3:Bb4:.8:88 6:D5:1.4:94:f', 10: '10:Eb5:.8:88 11:G5:.8:88 14:Bb5:1.4:98:f', 11: '0:A4:.8:90 3:C5:.8:88 6:F5:1.4:94 8:F#4:.8:90 10:A4:.8:92 12:C5:.8:94 14:D5:1.4:100:f',
        12: '0:C5:.8:92 3:Eb5:.8:88 6:G5:1.4:94:f 14:Bb5:1.4:92', 13: '0:G5:1.4:96 3:G5:.8:88 6:Bb5:1.4:96 8:A5:.8:92 10:C6:.8:94 12:A5:.8:96 14:F#5:1.4:100',
        18: '0:G5:1.4:98 3:F5:.8:88 6:D5:1.4:92 10:Bb4:.8:88 11:C#5:.9:98', 20: '14:F#5:1.4:98',
        # One stab for each place.
        21: '0:D5:2:96:f 8:F5:2:96:f', 22: '0:G5:1.4:94 4:G5:1.4:96 8:A5:2:96:f', 23: '0:Bb5:2:96:f 8:F5:2:94:f', 24: '0:G5:2:96:f 8:F#5:1.2:94 11:A5:.8:94 14:C6:1.4:100',
        25: '0:Bb5:7:98 8:G5:5:88', 26: '0:G5:1.2:92 4:Bb5:1.2:94 8:A5:1.2:96 12:C6:1.2:98', 27: '0:Bb5:1.2:98 4:D6:1.2:98 8:F#5:.8:92 10:A5:.8:94 12:C6:2.4:100:f',
        33: '14:G5:1.4:84', 34: '0:F#4:1.2:84 4:A4:1.2:88 8:C5:1.2:92 11:D5:.8:96 12:F#5:1.6:100'}
# In the finale the brass takes over the synth's tune.
HOOK |= {35: '0:G4:1.6:96 2:Bb4:.8:88 3:C5:1.8:94 6:D5:2.8:98 '+STAB, 36: '0:G4:.8:92 3:Bb4:.8:88 6:D5:1.4:94 8:F5:1.4:96 10:D5:.8:90 11:C5:1.4:92 14:D5:1.4:96:f',
         37: '0:G4:1.6:96 2:Bb4:.8:88 3:Eb5:1.8:96 6:D5:2.8:96 10:Eb5:.8:90 11:G5:.8:92 14:Bb5:1.4:100:f', 38: '0:C5:1.4:98:f 4:Eb5:1.4:98:f 8:G5:1.4:98:f 12:Bb5:1.4:100:f',
         39: '0:G5:2.6:100 3:F5:.8:92 4:D5:1.6:94 6:F5:1.6:96 8:G5:2.6:98 11:Bb5:.8:94 12:C6:1.6:98 14:D6:1.6:100', 40: '0:Bb5:2.6:100 3:G5:.8:92 4:Bb5:1.6:96 8:A5:1.4:94 10:C6:1.4:96 12:D6:3:100:f',
         41: '0:G5:1.6:100', 43: '0:G4:9:70', 'up': '0:G5:1.6:100 8:G4:8:74'}
TALK = {8: '0:G4:1.6:88 2:Bb4:.8:80 3:C5:1.8:88 6:D5:2.8:94', 9: '8:F5:1.4:90 10:D5:.8:84 11:C5:1.4:86 13:Bb4:.8:80 14:C5:1.6:86', 10: '0:G4:1.6:88 2:Bb4:.8:80 3:Eb5:1.8:90 6:D5:2.8:94', 11: '4:C5:1.4:84',
        12: '8:G5:1.4:92 10:F5:.8:86 11:Eb5:1.4:88 13:D5:.8:84', 21: '3:G4:.8:82 4:Bb4:.8:84 5:C5:2:88 11:D5:.8:84 12:F5:2.6:90', 22: '2:Eb5:.8:82 6:G5:.8:86 11:F5:.8:84 12:C5:2.6:88', 23: '3:G4:.8:82 4:Bb4:.8:84 5:D5:2:88 11:F5:.8:86 12:D5:2.6:88',
        24: '3:Eb5:.8:84 4:G5:2:90', 25: '4:G4:1.6:86 6:Bb4:.8:80 7:C5:1.8:88 10:D5:5:94', 27: '0:G5:3:94 4:F5:3:90',
        31: '0:G4:1.6:62 2:Bb4:.8:58 3:C5:1.8:62 6:D5:5:68', 32: '0:G4:1.6:70 2:Bb4:.8:64 3:Eb5:1.8:72 6:D5:5:76', 33: '0:G4:1.6:78 2:Bb4:.8:72 3:C5:1.8:80 6:Eb5:2.8:84 10:D5:.8:80 11:Eb5:.8:82 12:G5:3:90',
        39: '4:G5:1.4:90 6:A5:.8:86 7:Bb5:3:94', 43: '0:G4:1.6:60 2:Bb4:.8:54 3:C5:1.8:60 6:D5:8:64', 'home': '0:G4:1.6:60 2:Bb4:.8:54 3:C5:1.8:60 6:D5:6:64', 'flight': '0:Eb5:2.8:66 4:D5:1.6:60 6:Bb4:1.6:58 8:C5:2.8:64 12:D5:3:66'}
# Kantele: a lamp every half beat, then the climb back above the city.
LAMPS = {28: '0:G4 2:Bb4 4:C5 6:D5 8:F5 10:D5 12:C5 14:Bb4', 29: '0:G4 3:Bb4 6:Eb5 8:G5 11:F5 14:D5', 30: '0:G5 3:Eb5 6:C5 8:F#5 11:D5 14:A4', 41: '4:G4 6:Bb4 7:C5 8:D5 10:F5 11:G5 12:Bb5 14:C6',
         42: '0:G5 1:Bb5 2:Eb6 4:G5 5:Bb5 6:D6 8:A5 9:C6 10:F6 12:C6 13:F6 14:G6', 'up': '2:G4 3:Bb4 4:D5 5:F5 6:G5 7:Bb5', 'flight': '0:G4 2:Bb4 4:Eb5 6:G5 8:A5 10:F5 12:C5 14:A4'}
CHOP = '....7..x....7.x.'
CHOPS = {bar: CHOP for bar in (5, 6, 8, 9, 10, 11, 12, 13, 21, 22, 23, 24, 32, 33)} | {bar: '..7.7..x.x7.7.x.' for bar in (26, 27, 35, 36, 37, 38, 39, 40)} | {18: '....7..x7.x.....'}
ORGAN = {5, 6, 8, 9, 10, 11, 12, 13, 21, 22, 23, 24, 26, 27, 35, 36, 37, 38, 39, 40}
# bar, beats, chord, strength: bowed and airy, only where the picture rests.
PADS = [(25, 4, 'Eb', .5), (28, 4, 'Gm', .5), (29, 4, 'Eb', .5), (30, 2, 'Cm', .5), (30.5, 2, 'D', .5), (33, 4, 'Cm', .42), (34, 3.4, 'D', .56), (42, 4, 'Eb', .4), (43, 3.8, 'Gm', .46), ('flight', 2, 'Eb', .46), ('flight.5', 2, 'F', .46), (44, 3.4, 'Gm', .44), ('home', 3.6, 'Gm', .4)]
LIFTED = {35, 36, 37, 38, 39, 40}
# sound, bar, beat, beats, dB, pan
EFFECTS = [
    ('contact', 1, 1, 2, -10, 0), ('breaker', 2, 1, 2, -17, -.3), ('block', 2, 2, 1, -17, .4), ('block', 2, 4, 1, -17, -.4), ('block', 3, 1, 1, -16, .5), ('block', 3, 3, 1, -16, -.5),
    ('riser', 3, 1, 7, -13, 0), ('double_bell', 4, 1, 3, -9, 0), ('impact', 5, 1, 3, -8, 0), ('run', 5, 1, 2, -15, 0), ('run', 5, 3, 2, -15, 0), ('spark', 7, 1, 4, -10, 0), ('run', 7, 1, 4, -13, 0),
    ('doors', 12, 2, 2, -17, .3), ('warning', 17, 1, 2.6, -14, .2), ('doors', 17, 4, 1.6, -11, 0), ('ticket', 18, 1, 1, -10, 0), ('gust', 18, 3.5, 7, -13, 0), ('landing', 20, 3, 2, -8, 0), ('impact', 21, 1, 3, -9, 0),
    ('tram_bell', 25, 1, 5, -16, .3), ('rain', 28, 1, 6, -20, 0), ('relay', 28, 1, 1, -14, -.4), ('relay', 28, 2, 1, -14, .4), ('relay', 28, 3, 1, -14, -.4), ('relay', 28, 4, 1, -14, .4),
    ('whoosh', 30, 4, 1.4, -14, 0), ('whoosh', 31, 4, 1.4, -14, 0), ('whoosh', 32, 4, 1.4, -14, 0), ('whoosh', 33, 4, 1.4, -14, 0), ('riser', 33, 1, 7.4, -12, 0), ('impact', 35, 1, 3, -8, 0),
    ('tram_bell', 37, 1, 4, -15, -.2), ('run', 39, 1, 6, -16, 0), ('impact', 41, 1, 4, -8, 0), ('riser', 41, 2, 7, -17, 0), ('tram_bell', 43, 1, 6, -15, 0),
    ('gust', 'wind', 1, 4, -13, 0), ('impact', 'up', 1, 4, -8, 0), ('tram_bell', 'up', 3, 6, -15, 0)]


# The bell passes between the two sides. The last fill leaves room for the contact wire.
FORM.update(zip(RIDES, ['Gm', 'Eb Bb', 'Cm', 'Gm F', 'Eb', 'Cm D']))
RIG.update(zip(RIDES, [BREAK, BREAK2, BREAK | SHAKE, BREAK2 | SHAKE, FULL, FILL]))
BASS.update(zip(RIDES, [WALK, 'R.r.R.r.R.r.R.Of', WALK, 'Rr.RrO.RrR.F..Of', WALK, 'R.r.R.O.R...F...']))
CHOPS.update(dict.fromkeys(RIDES[1:5], CHOP))
ORGAN.update(RIDES[2:])
LAMPS.update(rack='0:G5 3:D5 6:Bb4 12:D5', wheel='0:Eb5 6:G5 8:F5 14:D5',
             park='0:C5 4:Eb5 8:G5 12:Bb5', snow='0:D6 6:Bb5 8:A5 14:F5',
             lights='0:G5 4:Bb5 7:G5 10:Eb5 12:Bb4', cross='0:C5 3:Eb5 6:G5 8:F#5 11:A5')
EFFECTS.extend([('double_bell', 'rack', 1, 2, -17, -.3), ('rain', 'snow', 3, 3, -21, .3)])


def setup(bars):
    """Point the players at this list of bars. Every table above is by the bar of the piece as it was first written."""
    n = len(bars)
    where = {source: at for at, source in enumerate(bars, 1)}
    score.BARS, score.LENGTH, score.LIFT, score.STRAIGHT, score.SWING = n, score.BAR*n, set(), set(), 0
    score.place.__defaults__ = 0., 0
    mix.LENGTH = score.LENGTH
    spread = lambda table: {where[source]: row for source, row in table.items() if source in where}
    score.RIG, score.CRASH, score.TOMS = map(spread, (RIG, CRASH, TOMS))
    names = {at: FORM[source].split() for source, at in where.items()}
    chord = lambda at, step: names[at][int(step)*len(names[at])//16]
    root = lambda at, step: (lambda key: key-12 if key > 45 else key)(KEYS({'Gm': 'G2', 'Cm': 'C2'}.get(chord(at, step), chord(at, step)+'2')))
    lifted = {where[bar] for bar in LIFTED if bar in where}

    def bass():
        stem = Stem('bass')
        rng = stem.rng
        for at, line in spread(BASS).items():
            assert len(line) == 16, at
            if at in lifted:
                continue
            for step, mark in enumerate(line):
                if mark == '.':
                    continue
                shine = OPEN.get(bars[at-1], 1)
                cut = 240+1080*shine+500*min(1, .2+shine)*np.sin(at*2.1+step*.7)**2
                key = root(at, step)+{'R': 0, 'r': 0, 'O': 12, 'F': 7, 'f': 10}[mark]
                stem.add(place(at, step), band.traction(rng, key, .8*STEP/RATE, (.62 if mark in 'rf' else .92)*(.7+.3*min(1, 2*shine)), cut), .56, loose=1)
        for at in lifted:  # Vaihde's octaves, straight eighths.
            for step in (0, 2, 4, 6, 7, 8, 10, 12, 14, 15):
                up = step % 4 == 2 or step in (7, 15)
                y = band.bass(rng, root(at, step)+12*up, (1.5 if step % 4 == 0 else .8)*STEP/RATE, .78 if up else .95)
                stem.add(place(at, step)+60, y, .62, loose=1.2)
        return stem

    def harmony():
        stem = Stem('harmony')
        rng = stem.rng
        for at, line in spread(CHOPS).items():
            for step, mark in enumerate(line):
                if mark == '.':
                    continue
                keys, v = CHORDS[chord(at, step)], (.42 if mark == 'x' else int(mark)/9)*rng.uniform(.92, 1.05)
                stem.add(place(at, step), band.guitar(rng, [k+12 for k in keys[1:]], .8*STEP/RATE, v, mark == 'x'), .4, .3, .08, 2)
                if mark != 'x':
                    stem.add(place(at, step), band.clav(rng, keys[:3], .7*STEP/RATE, v, .4+.3*np.sin(at)), .28, -.45, .05, 2)
        for at in (where[bar] for bar in ORGAN if bar in where):
            for i, name in enumerate(names[at]):
                beats, start, keys = 4/len(names[at]), place(at, i*16/len(names[at])), CHORDS[name]
                stem.add(start, band.organ(rng, keys, min(beats, 3.6)*BEAT/RATE*.94, .55), .13, wet=.1)
                if at in lifted:  # Vaihde's strings, an octave above the chord.
                    stem.add(start, band.strings(rng, [keys[-1]+12, keys[1]+12], beats*BEAT/RATE*.93, .66), .19, wet=.2)
        for bar, beats, name, v in PADS:
            half = str(bar).endswith('.5')
            whole = bar.removesuffix('.5') if isinstance(bar, str) else int(bar)
            if whole in where:
                start = place(where[whole], 8 if half else 0)
                for key in CHORDS[name]:
                    for part, pan in (('a', .45), ('s', -.45)):
                        stem.add(start, band.ensemble(rng, key, beats*BEAT/RATE*.93, v, part), .2, pan, .3)
        return stem

    def lead():
        stem = Stem('lead')
        rng = stem.rng
        for at, line in spread(HOOK).items():
            for step, (key,), hold, v, fall, _ in tokens(line, at):
                pool = {k+o for k in CHORDS[chord(at, step)] for o in (-12, 0, 12, 24)}
                under = sorted(k for k in pool if k < key-2)[-2:]
                stem.add(place(at, step), band.brass(rng, [*under, key], hold, v, fall), .33, wet=.14, loose=0 if step == 0 else 1.6)
        for at, line in spread(TALK).items():
            before = None
            for step, (key,), hold, v, *_ in tokens(line, at):
                stem.add(place(at, step)+90, band.lead(rng, key, hold, v, before), .26, .05, .12, 1.4)
                before = key
        for at, line in spread(LAMPS).items():
            for i, note in enumerate(line.split()):
                step, name = note.split(':')
                side = -.5 if i % 2 else .5
                stem.add(place(at, float(step)), band.ensemble(rng, KEYS(name), 1.1, .7, 'k'), .5, side, .3)
                stem.add(place(at, float(step)), tram.bell(rng, KEYS(name)+12, .5)*.08, .5, side, .3)
        return stem

    def effects():
        stem = Stem('effects')
        for i, (name, bar, beat, beats, db, pan) in enumerate(EFFECTS):
            if bar in where:
                y = tram.EFFECTS[name](np.random.default_rng([7, i]), beats*BEAT/RATE)
                stem.add(place(where[bar], (beat-1)*4), y/np.abs(y).max(), 10**(db/20), pan, .15)
        return stem

    score.PLAYERS = dict(drums=score.drums, bass=bass, harmony=harmony, lead=lead, effects=effects)
    flat = [(1, 0), (n+1, 0)]
    mix.SHADE = [(1, 1), (n+1, 1)]
    mix.RIDE = dict(drums=flat, bass=flat, harmony=flat, lead=flat, effects=flat)
    if 14 in where:  # The way down to the train is heard through the floor.
        mix.SHADE = [(1, 1), (13.99, 1), (14, .1), (where[17], .2), (where[17]+.7, 1), (n+1, 1)]
        up, down = where[35], where[41]
        mix.RIDE |= dict(drums=[(1, 0), (up, 0), (up, 1), (down, 1), (down, 0), (n+1, 0)], lead=[(1, 0), (up, 0), (up, 1), (down, 1), (down, 0), (n+1, 0)])
    mix.BREATHS = where[5], where[35]
    if 'wind' in where:
        mix.BREATHS = where[5],
    mix.OUTRO = 240  # The last bar runs into the first.


if __name__ == '__main__':
    os.nice = lambda _: 0  # Already last in the shared turn.
    PIECES = {'cut': FILM, 'short': SHORT}
    for name in sys.argv[1:] or PIECES:
        setup(PIECES[name])
        mix.OUT = OUT/f'vuorovali-{name}'
        mix.OUT.mkdir(parents=True, exist_ok=True)
        with multiprocessing.get_context('fork').Pool(2) as pool:
            print(*pool.map(mix.perform, score.STEMS, 1))
        print(name, json.dumps(mix.master()), flush=True)
        (mix.OUT/'virroitin-preview.m4a').rename(OUT/f'vuorovali-{name}.m4a')
