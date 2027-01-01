"""Yövuoro, the night shift. A humppa in A minor at 28 pictures an oom-pah, and C major with everybody at midnight.

The tune turns around E and its lower neighbour. The countdown ends on that neighbour, over G seven with a sharp fifth,
so that midnight begins on the first note of the tune.
"""
from desk import KEYS, Sheet

CHORDS = dict(Am='A3 C4 E4', E='G#3 B3 D4', A='G3 C#4 E4', Dm='A3 D4 F4', C='G3 C4 E4', C7='G3 Bb3 E4', F='A3 C4 F4', Fm='Ab3 C4 F4', G='G3 B3 F4')
FORM = {3: 'Am', 4: 'E', 5: 'E', 6: 'Am', 7: 'A', 8: 'Dm', 9: 'Am E', 10: 'Am', 19: 'C', 20: 'F', 21: 'G', 22: 'C7 F Fm', 23: 'G C'}
SPLIT = {22: [('C7', 0), ('F', 8), ('Fm', 12)]}
TUNE = {3: '0:E5:2.7:92 3:D#5:.8:78 4:E5:1.8:86 6:A5:1.8:90 8:C6:2.7:98 11:B5:.8:82 12:A5:3.6:90', 4: '0:G#5:1.8:88 2:A5:1.8:86 4:B5:3.6:94 8:E5:5.4:90',
        5: '0:D5:2.7:92 3:C#5:.8:78 4:D5:1.8:86 6:G#5:1.8:90 8:B5:2.7:98 11:A5:.8:82 12:G#5:3.6:90', 6: '0:A5:1.8:90 2:B5:1.8:88 4:C6:3.6:98 8:A5:5.4:90',
        7: '0:E5:2.7:94 3:D#5:.8:80 4:E5:1.8:88 6:A5:1.8:92 8:C#6:2.7:100 11:D6:.8:88 12:E6:3.6:108', 8: '0:D6:2.7:102 3:C#6:.8:86 4:D6:1.8:92 6:A5:1.8:88 8:F5:5.4:94',
        9: '0:E5:1.8:88 2:A5:1.8:90 4:C6:1.8:96 6:A5:1.8:88 8:B5:1.8:94 10:A5:.8:84 11:G#5:.8:84 12:F#5:1.8:88 14:G#5:1.8:92', 10: '0:A5:1.6:98 2:E5:1.6:88 4:A5:2:102',
        19: '0:E5:2.8:106 3:D#5:.9:92 4:E5:1.9:100 6:G5:1.9:102 8:C6:5.7:112 14:B5:1.9:100', 20: '0:A5:1.9:102 2:Bb5:1.9:102 4:C6:3.8:108 8:A5:5.7:106 14:F5:1.9:98',
        21: '0:D5:2.8:102 3:C#5:.9:90 4:D5:1.9:98 6:G5:1.9:102 8:B5:2.8:108 11:C6:.9:98 12:D6:3.8:110', 22: '0:E6:3.8:116 4:D6:1.9:106 6:C6:1.9:104 8:A5:3.8:106 12:Ab5:3.8:106',
        23: '0:G5:2.8:106 3:F#5:.9:94 4:G5:1.9:102 6:B5:1.9:106 8:C6:6:114'}
BASS = {2: '10:E2:1.6:70 12:F#2:1.6:78 14:G#2:1.6:86', 3: '0:A2:2.6:98 4:E2:2.6:88 8:A2:2.6:94 12:E2:2.6:88', 4: '0:B2:2.6:96 4:E2:2.6:88 8:G#2:2.6:94 12:E2:2.6:90',
        5: '0:B2:2.6:96 4:E2:2.6:88 8:D2:2.6:94 12:E2:2.6:90', 6: '0:A2:2.6:98 4:E2:2.6:88 8:A2:1.8:94 10:G2:1.6:84 12:A2:1.8:88 14:B2:1.6:90',
        7: '0:C#3:2.6:100 4:A2:2.6:90 8:E2:2.6:94 12:C#3:2.6:92', 8: '0:D3:2.6:100 4:A2:2.6:90 8:F2:2.6:94 12:D2:1.8:90 14:F2:1.6:92',
        9: '0:E2:2.6:98 4:A2:2.6:90 8:E2:2.6:96 12:B2:1.8:90 14:G#2:1.6:92', 10: '0:A2:1.8:100 2:E2:1.8:92 4:A2:2:102',
        11: '0:F2:6:62 8:C2:6:56', 12: '0:D2:6:62 8:E2:5:56',
        19: '0:C3:2.8:102 4:G2:2.8:96 8:C3:2.8:100 12:E2:1.8:96 14:E2:1.6:92', 20: '0:F2:2.8:102 4:C3:2.8:96 8:F2:2.8:100 12:A2:1.8:96 14:A2:1.6:94',
        21: '0:B2:2.8:102 4:G2:2.8:96 8:D3:2.8:100 12:G2:1.8:96 14:B2:1.6:96', 22: '0:C3:2.8:102 4:Bb2:2.8:98 8:A2:2.8:100 12:Ab2:2.8:102',
        23: '0:G2:2.8:104 4:G2:1.8:96 6:B2:1.6:98 8:C3:2:106 12:G2:1.8:100 14:C2:2:108'}
TROMBONE = {4: '10:E4:1:88 12:G#4:2.4:94:f', 6: '10:C4:1:86 12:E4:2.4:92:f', 8: '10:D4:1:90 11:E4:.8:88 12:F4:2.6:98:f', 9: '0:C4:3.6:84 4:E4:3.6:86 8:D4:3.6:88 12:B3:3.4:86'}
HUMPPA = dict(kick='7...5...7...5...', tap='..7...7...7...7.', swish='4...4...4...4...', points='......3.......4.')
GALLOP = dict(kick='9...9...9...9...', snare='3.8.3389338.3389', open='..6...6...6...6.', hat='6354635463546354', shaker='4635463546354635')
COUNT = [(15, 0, 'C4', 'E3 A3', 'A2'), (15, 8, 'D4', 'E3 B3', 'G#2'), (16, 0, 'E4', 'G3 C4', 'G2'), (16, 8, 'F4', 'A3 D4', 'F2'), (17, 0, 'G4', 'B3 E4', 'E2'),
         (17, 8, 'A4', 'C4 F4', 'F2'), (17, 12, 'B4', 'D4 G4', 'G2'), (18, 0, 'C5', 'D4 F4', 'Ab2'), (18, 4, 'D5', 'F4 B4', 'B2'), (18, 8, 'D#5', 'F4 B4', 'G2')]


def chord_at(bar, step):
    if bar in SPLIT:
        return [name for name, start in SPLIT[bar] if start <= step][-1]
    names = FORM[bar].split()
    return names[int(step)*len(names)//16]


def below(chord, key, count):
    pool = {KEYS(k)+o for k in CHORDS[chord].split() for o in (0, 12, 24)}
    return sorted(k for k in pool if k < key-2)[-count:]


def compose():
    s = Sheet('c-yovuoro', 'Yövuoro', 28, 25, dict(opening=(1, 2), drop=(3, 10), winter=(11, 12), hush=(13, 14), count=(15, 18), midnight=(19, 23), tail=(24, 25)), swing=.05)
    s.hits = [(bar, step) for bar, step, *_ in COUNT]
    s.part('kick', 'kick', -20, low=30, hall=0, loose=0, group='drums')
    s.part('snare', 'snare', -20, .04, .1, loose=2, group='drums')
    s.part('tap', 'tap', -23, .1, .08, loose=2.5, group='drums')
    s.part('swish', 'swish', -31, -.2, .05, loose=4, group='drums')
    s.part('hat', 'hat', -29, .3, .02, loose=1.8, group='drums')
    s.part('open', 'open', -27, .22, .03, loose=1.5, group='drums')
    s.part('shaker', 'shaker', -30, -.4, .03, loose=2.5, group='drums')
    s.part('crash', 'crash', -24, -.1, .1, loose=0, group='drums')
    s.part('timpani', 'timpani', -18.5, -.1, .16, low=40, loose=1, group='drums')
    s.part('joint', 'joint', -22.5, .2, .15, low=45, loose=1.5, group='drums')
    s.part('points', 'points', -25, -.4, .15, loose=1.5, group='drums')
    s.part('bass', 'upright', -18, low=35, hall=.03, pump=.2, loose=2, late=2, group='bass')
    s.part('tuba', 'horn', -22, .05, low=38, hall=.08, pump=.2, loose=2, group='bass')
    s.part('pah', 'accordion', -23, -.3, .1, 150, .1, 3)
    s.part('kantele', 'kantele', -24, .35, .25, 160, 0, 3.5)
    s.part('air', 'air', -26, 0, .35, 150, loose=8)
    s.part('violins', 'violins', -19.5, -.12, .2, 180, .08, 4, -2, 'tune')
    s.part('reeds', 'accordion', -18, .15, .13, 150, .05, 4, 0, 'tune')
    s.part('brass', 'brass', -20, .05, .16, 110, .08, 3, 0, 'tune')
    s.part('horn', 'horn', -21, .3, .22, 90, .1, 5, 3, 'tune')
    s.part('run', 'violins', -19.5, .3, .18, 180, .08, 3, 0, 'tune')
    s.part('whistler', 'whistler', -24, -.1, .3, 300, 0, 6, 0, 'tune')
    s.part('glock', 'glock', -27, -.35, .28, 300, 0, 3, 0, 'tune')
    s.part('bell', 'bell', -20.5, .2, .25, 200, 0, 1.5, 0, 'effects')
    s.part('far', 'bell', -32, .25, 1.3, 300, 0, 0, 0, 'effects')
    for name, level in (('doors', -27), ('contact', -21), ('spark', -23), ('riser', -28), ('impact', -21), ('relay', -33), ('gust', -31), ('hum', -38)):
        s.part(name, 'fx-'+name, level, 0, .12, 35, loose=0, group='effects')

    # The last tram waits. Its driver whistles, and somebody in the back unbuckles an accordion.
    s.fx('hum', 1, 0, 28)
    s.fx('doors', 1, 0, 4, -4)
    s.line('whistler', 1, '0:E5:2.7:66 3:D#5:.8:54 4:E5:1.8:62 6:A5:1.8:66 8:C6:2.7:72 11:B5:.8:58 12:A5:3.6:66')
    s.line('whistler', 2, '0:G#5:1.8:62 2:A5:1.8:62 4:B5:3.4:68 8:E5:3.6:62')
    s.row('joint', 1, '5.4.....5.4.....')
    s.row('joint', 2, '5.4.....5.4.....')
    s.line('pah', 1, '8:A3+C4+E4:7:34')
    s.line('pah', 2, '0:G#3+B3+D4:7:40 10:G#3+B3+D4:1.1:56 12:G#3+B3+D4:1.1:64 14:G#3+B3+D4:1.1:74')
    s.line('bell', 2, '8:E5:3:56')
    s.row('tap', 2, '..........4.5.6.')

    for bar, line in BASS.items():
        s.line('bass', bar, line)
        if bar > 18:
            s.line('tuba', bar, line)
    for bar, line in TUNE.items():
        joy = bar > 18
        for token in line.split():
            step, name, length, touch = token.split(':')
            top, chord = KEYS(name), chord_at(bar, float(step))
            # The second time round the right hand adds a voice, and at midnight a full one.
            under = below(chord, top, 2 if joy else 1) if bar > 6 and float(length) > 1 else []
            s.note('reeds', bar, step, [*under, top], float(length), int(touch))
            if joy:
                s.note('violins', bar, step, [top, top+12], float(length)*1.05, int(touch))
                s.note('brass', bar, step, [k-12 for k in [*under, top]], float(length), int(touch))
                s.note('glock', bar, step, [top+12], 2, int(touch))
    for bar, line in TROMBONE.items():
        s.line('brass', bar, line, gain=.9)
    s.line('violins', 7, '0:G4:7.4:62 8:A4:7.4:66')
    s.line('violins', 8, '0:F4:7.4:66 8:D5:7.4:70')
    s.line('violins', 9, '0:C5:7.4:68 8:B4:7.4:70')
    for bar in FORM:
        for step in (2, 6, 10, 14):
            if bar == 10 or (bar == 23 and step > 8):
                continue
            keys = [KEYS(k) for k in CHORDS[chord_at(bar, step)].split()]
            s.note('pah', bar, step, keys, 1.15, 84 if step % 8 == 2 else 78, gain=1.4 if bar > 18 else 1)
    for bar in range(3, 10):
        s.kit(bar, **HUMPPA)
        if bar > 6:
            s.kit(bar, shaker='3425342534253425', snare='....2..2....2.23' if bar < 9 else '..2...2.3.4.5678')
    s.row('tap', 6, '...........4.5.7')
    # The tram keeps time as well: two bogies over a joint, and a bell on the first word of each verse.
    for bar in range(3, 10):
        s.row('joint', bar, '6.5.........5.4.' if bar % 2 else '........6.5.....')
    s.line('bell', 3, '0:E6:4:70')
    s.line('bell', 7, '0:E6:3:80 2:E6:4:72 12:E6:4:84')
    # Stop. The bell has the last word.
    s.kit(10, kick='8.8.9...........', tap='8.8.9...........', snare='....6...........')
    s.line('bell', 10, '8:A5:2:84 10:A5:3:78')
    s.fx('contact', 3, 0, 4, -4)
    s.fx('crash', 7, 0, 1, -7)

    # Winter: a music box in the snow, with little bells on the reins.
    for bar, line in {11: '0:C6:3.7:78 4:B5:3.7:68 8:E5:3.7:72 11:A5:1:54 12:G5:3.7:64', 12: '0:A5:3.7:74 4:F5:3.7:66 8:E5:2:64 10:D5:2:56 12:B4:3.7:58'}.items():
        s.line('glock kantele-12', bar, line, up=12)
        s.kit(bar, shaker='6.4.5.4.6.4.5.4.', joint='4.3.............')
    s.line('kantele', 11, '2:C4:3:50 4:E4:3:52 6:A4:3:54 10:C4:3:50 14:E4:3:50')
    s.line('kantele', 12, '2:D4:3:50 4:F4:3:52 6:A4:3:52 10:E4:3:46 14:G#4:3:46')
    s.line('air', 11, '0:E4+A4+C5:15:64')
    s.line('air', 12, '0:D4+F4+A4:7:62 8:D4+E4+G#4:7:58')
    s.fx('gust', 10, 12, 22)

    # 23:59. The driver has forgotten how it goes on.
    for bar in (13, 14):
        for step in (0, 4, 8, 12):
            s.fx('relay', bar, step, 2, 0 if step % 8 == 0 else -5)
    s.line('air', 13, '0:E4+B4:27:36')
    s.line('whistler', 13, '4:E5:2.7:42 7:D#5:.8:34 8:E5:5:40')
    s.line('whistler', 14, '4:E5:2.7:38 7:D#5:4:34')

    for i, (bar, step, top, inner, low) in enumerate(COUNT):
        v = 66+5*i
        long = 1 if i > 4 else 2
        keys = '+'.join([*inner.split(), top])
        s.line('reeds', bar, f'{step}:{keys}:{3*long:.1f}:{v}', up=12)
        s.line('brass', bar, f'{step}:{keys}:{2.4*long:.1f}:{v}')
        s.line('violins', bar, f'{step}:{top}:{3.6*long:.1f}:{v}', up=12)
        s.line('bell', bar, f'{step}:{top}:{5*long}:{v+8}', up=12)
        s.line('bass tuba-0', bar, f'{step}:{low}:{3*long:.1f}:{v}')
        s.line('timpani', bar, f'{step}:{"C3" if i % 2 == 0 else "G2"}:3:{v}')
        s.note('kick', bar, step, [], 1, v)
        s.note('snare', bar, step, [], 1, v-10)
        if i < 5:  # The humppa goes on under the numbers and gets nervous.
            s.line('pah', bar, f'{step+2}:{keys}:1:{v-24} {step+6}:{keys}:1:{v-18}')
            s.line('bass', bar, f'{step+4}:{low}:2:{v-16}')
            s.note('tap', bar, step+2, [], 1, 50+5*i)
            s.note('tap', bar, step+6, [], 1, 56+5*i)
            for k in range(8-min(i, 4), 8):
                s.line('timpani', bar, f'{step+k}:{"G2" if i % 2 == 0 else "C3"}:.8:{26+5*i+3*(k-4)}')
        else:
            s.line('pah', bar, f'{step+2}:{keys}:1:{v-10}')
            s.note('tap', bar, step+2, [], 1, 80)
    s.fx('riser', 16, 8, 26, 0)
    s.silence(18, 12)

    s.fx('impact', 19, 0, 10, 2)
    s.fx('spark', 19, 0, 9)
    s.fx('spark', 22, 0, 8, -2)
    for bar, db in ((19, 2), (20, -5), (21, -1), (22, 0), (23, -2)):
        s.fx('crash', bar, 0, 1, db)
    s.fx('crash', 23, 14, 1, 1)
    for bar in range(19, 23):
        s.kit(bar, **GALLOP)
    s.row('snare', 22, '3.8.3389345678..')
    s.kit(23, kick='9...9...9...9.9.', snare='3.8.338999..9.9.', open='..6...6.........', hat='6354635463......')
    for bar, line in {19: '0:C3:3:104 4:G2:2:84 8:C3:3:96 12:G2:1:84 14:G2:1:80 15:G2:1:84', 20: '0:C3:3:98 8:C3:3:92 14:G2:1:84', 21: '0:G2:3:100 4:G2:1:80 8:G2:3:96 12:G2:1:84 13:G2:1:86 14:G2:1:90 15:G2:1:94',
                      22: '0:C3:3:104 8:C3:3:96 12:Ab2:3:100', 23: '0:G2:3:102 4:G2:1:86 5:G2:1:86 6:G2:1:92 7:G2:1:96 8:C3:3:106 12:G2:2:98 14:C3:6:110'}.items():
        s.line('timpani', bar, line)
    # The horns sing against the tune, mostly the other way.
    for bar, line in {19: '0:G4:7.6:96 8:E4:3.8:96 12:G4:3.8:98', 20: '0:F4:3.8:96 4:A4:3.8:98 8:F4:3.8:98 12:D4:3.8:96', 21: '0:B4:7.6:100 8:G4:3.8:98 12:F4:3.8:100', 22: '0:G4:3.8:102 4:Bb4:3.8:104 8:C5:3.8:106 12:C5:3.8:106', 23: '0:D4:3.8:102 4:F4:3.8:104 8:E4:3:106'}.items():
        s.line('horn', bar, line)
    for bar, peal in {19: 'C6 G5 E5 G5', 20: 'A5 C6 F5 A5', 21: 'D6 B5 G5 D6', 22: 'E6 C6 A5 C6', 23: 'G5 B5 C6'}.items():
        for i, name in enumerate(peal.split()):
            s.line('bell', bar, f'{4*i}:{name}:4:{74 if i else 96}')
    # The second desk runs up to the next phrase each time the tune rests.
    s.line('run', 20, '8:F4:.9:80 9:G4:.9:80 10:A4:.9:84 11:Bb4:.9:86 12:C5:.9:90 13:D5:.9:94 14:E5:.9:98 15:F5:.9:102')
    s.line('run', 21, '12:G4:.9:84 13:A4:.9:88 14:B4:.9:94 15:D5:.9:100')
    s.line('run', 23, '8:C5:.9:90 9:D5:.9:92 10:E5:.9:96 11:F5:.9:100 12:G5:1.6:106')
    # Pom, pom.
    for part, keys in (('reeds', 'G4+C5+E5+G5'), ('brass', 'G3+C4+E4+G4'), ('violins', 'E5+G5+C6')):
        s.line(part, 23, f'14:{keys}:2:110')
    s.line('horn brass', 23, '12:G3:1.6:98')
    s.line('far', 24, '12:C6:16:90')
    s.rides = [(1, -2.5), (2.6, -2.5), (3, 1), (7, 1), (7, 1.5), (11, 1.5), (11, -1), (13, -3), (15, -3), (15, -3), (17.7, -1.3), (17.74, -2.4), (18.4, -1.2), (18.7, .6), (19, 1.2), (24, 1.2), (24, 0), (26, 0)]
    return s
