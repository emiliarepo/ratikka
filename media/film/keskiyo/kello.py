"""Kello, the bell and the clock. Four to the floor at 26 pictures a beat, F minor with a grin, A flat major at midnight.

The hook is the driver's foot on the bell: two short strokes and the fourth below, ding-ding-dong. In the countdown the
top climbs by semitones while the bass comes down by semitones.
"""
from desk import KEYS, Sheet

CHORDS = dict(Fm='Ab3 C4 Eb4 F4', Bb='Ab3 C4 D4 F4', Db='Ab3 C4 F4', C='G3 Bb3 E4', Eb='G3 Bb3 Db4 Eb4', Ab='Ab3 C4 Eb4', Cs='G3 Bb3 E4', Dbp='Ab3 Db4 F4', Bbm='Bb3 Db4 F4', Cm='G3 Bb3 Eb4')
FORM = {3: 'Fm', 4: 'Bb', 5: 'Db', 6: 'C', 7: 'Fm', 8: 'Bb', 9: 'Db Eb', 10: 'Fm', 20: 'Ab', 21: 'C', 22: 'Fm', 23: 'Dbp', 24: 'Bbm Eb', 25: 'Ab'}
BASS = {1: '0:F1:1:40 4:F1:1:44 8:F1:1:48 12:F1:1:52', 2: '0:F1:1:54 2:F1:1:44 4:F1:1:60 6:F1:1:50 8:F1:1:66 10:F1:1:58',
        3: '0:F1:2:100 3:F1:.9:84 6:F2:1.4:92 8:F1:1.6:94 11:Ab1:.9:86 12:Bb1:1.6:92 14:B1:1.6:94', 4: '0:Bb1:2:100 3:Bb1:.9:84 6:Bb2:1.4:92 8:Bb1:1.6:94 11:Ab1:.9:86 12:F1:1.6:92 14:C2:1.6:94',
        5: '0:Db2:2:100 3:Db2:.9:84 6:Db3:1.4:92 8:Db2:1.6:94 11:Ab1:.9:86 12:Db2:1.6:92 14:B1:1.6:94', 6: '0:C2:2:100 3:C2:.9:84 6:C3:1.4:92 8:Bb1:1.6:94 11:G1:.9:86 12:C2:1.6:92 14:E1:1.6:96',
        7: '0:F1:2:100 3:F1:.9:84 6:F2:1.4:92 8:F1:1.6:94 10:Eb2:.9:84 11:F2:.9:86 12:Ab1:1.6:92 14:A1:1.6:94', 8: '0:Bb1:2:100 3:Bb1:.9:84 6:Bb2:1.4:92 8:D2:1.6:94 11:F2:.9:86 12:Bb1:1.6:92 14:C2:1.6:94',
        9: '0:Db2:2:100 3:Db2:.9:86 6:Ab1:1.4:92 8:Eb2:2:98 11:Eb2:.9:86 12:G1:1.6:92 14:E1:1.6:96', 10: '0:F1:2:102 2:F1:1:90 4:F2:1.6:96 6:F1:2:100',
        11: '0:Db2:7:66 10:Ab1:3:56', 12: '0:C2:7:66 10:G1:3:56', 13: '0:Bb1:7:64 8:C2:6:60',
        20: '0:Ab1:2:102 2:Ab1:1:90 3:Ab1:.9:86 6:Ab2:1.4:96 8:Ab1:1.6:98 11:Eb2:.9:90 12:Ab1:1.6:96 14:Bb1:1.6:98', 21: '0:C2:2:102 2:C2:1:90 3:C2:.9:86 6:C3:1.4:96 8:E1:1.6:98 11:G1:.9:90 12:Bb1:1.6:96 14:E2:1.6:98',
        22: '0:F1:2:102 2:F1:1:90 3:F1:.9:86 6:F2:1.4:96 8:F1:1.6:98 11:C2:.9:90 12:Ab1:1.6:96 14:C2:1.6:98', 23: '0:Db2:2:102 2:Db2:1:90 3:Db2:.9:86 6:Db3:1.4:96 8:Db2:1.6:98 11:F1:.9:90 12:Ab1:1.6:96 14:B1:1.6:98',
        24: '0:Bb1:2:102 3:Bb1:.9:88 6:F2:1.4:96 8:Eb2:1.6:100 10:Eb2:.9:88 11:Eb2:.9:90 12:G1:1.6:98 14:Eb1:1.6:100', 25: '0:Ab1:1.6:104 2:Ab1:1.6:100 4:Ab1:10:104'}
HOOK = {3: '0:F5:1.1:98 2:F5:1.1:94 4:C5:3:100:f', 4: '0:F5:1.1:98 2:F5:1.1:94 4:D5:3:100:f', 5: '0:Ab5:1.1:100 2:Ab5:1.1:96 4:F5:3:100:f',
        6: '0:G5:1.1:98 2:G5:1.1:94 4:E5:3:98 8:E5:1.1:92 10:G5:1.1:96 12:Bb5:3:104:f', 7: '0:F5:1.1:98 2:F5:1.1:94 4:C5:3:100:f', 8: '0:F5:1.1:98 2:F5:1.1:94 4:D5:3:100:f',
        9: '0:Ab5:1.1:100 2:Ab5:1.1:96 4:F5:3:100 8:Bb5:1.1:102 10:Bb5:1.1:98 12:G5:3:102', 10: '0:C6:1.1:108 2:C6:1.1:104 4:Ab5:1.6:102 6:F5:2.4:106:f',
        20: '0:Ab5:1.7:104 2:Ab5:1.7:102 4:Eb5:5.6:106 10:F5:1.8:96 12:Ab5:1.8:100 14:Bb5:1.8:102', 21: '0:C6:1.7:108 2:C6:1.7:104 4:G5:5.6:106 10:Bb5:1.8:98 12:G5:1.8:96 14:E5:1.8:96',
        22: '0:Ab5:1.7:104 2:Ab5:1.7:102 4:F5:3.7:104 8:C6:1.7:106 10:C6:1.7:104 12:Ab5:3.7:104', 23: '0:Db6:1.7:110 2:Db6:1.7:106 4:Ab5:3.7:106 8:Db6:1.8:106 10:Bb5:1.8:100 12:Ab5:3.7:102',
        24: '0:Db6:4.8:108 5:C6:.9:98 6:Bb5:1.8:102 8:Bb5:1.8:102 10:Ab5:1.8:98 12:G5:1.8:100 14:Bb5:1.6:106', 25: '0:Ab5:1.7:110 2:Ab5:1.7:108 4:Eb6:9:114'}
ANSWER = {3: '8:Eb5:1.5:88 10:F5:.9:82 11:Ab5:1.6:94 13:G5:.8:82 14:F5:1.6:88', 4: '8:C5:1.5:86 10:D5:.9:82 11:F5:1.6:92 13:Ab5:.8:84 14:F5:1.6:88',
          5: '8:Eb5:1.5:88 10:F5:.9:82 11:Ab5:1.6:94 13:Bb5:.8:84 14:Ab5:1.6:90', 7: '8:Eb5:.9:86 9:F5:.9:84 11:Ab5:1.6:94 13:Bb5:.8:86 14:C6:1.8:96',
          8: '8:Bb5:1.5:92 10:Ab5:.9:86 11:F5:1.6:92 13:Eb5:.8:82 14:D5:1.8:88',
          20: '6:C5:.8:78 7:Eb5:.8:80 8:Ab5:1.8:88', 22: '4:C5:.8:80 5:Eb5:.8:82 6:F5:1.6:88 14:Eb5:1.6:86', 23: '4:F5:.8:80 5:Ab5:.8:84 6:Bb5:1.6:90'}
FLOOR = dict(kick='9...9...9...9...', snare='....9.......9..3', open='..7...7...7...7.', hat='6354635463546354', shaker='4536453645364536', points='...5..4....5..3.')
FLOOR2 = FLOOR | dict(kick='9...9...9...9..5', snare='....9..2.3..9..2', joint='..........6.5...')
FILL = FLOOR | dict(snare='....9..3.4.79.89', open='..7...7.........', kick='9...9...9.9.9...')
# top, two under it, bass
COUNT = [(16, 0, 'Bb4', 'E4 G4', 'C3'), (16, 8, 'B4', 'D#4 F#4', 'B2'), (17, 0, 'C5', 'E4 G4', 'Bb2'), (17, 8, 'C#5', 'E4 A4', 'A2'), (18, 0, 'D5', 'F4 Bb4', 'Ab2'),
         (18, 8, 'Eb5', 'G4 Bb4', 'G2'), (18, 12, 'E5', 'A#4 C#5', 'F#2'), (19, 0, 'F5', 'A4 C5', 'F2'), (19, 4, 'F#5', 'G#4 D5', 'E2'), (19, 8, 'G5', 'Bb4 Db5', 'Eb2')]


def below(chord, key, count=2):
    """The nearest chord notes under a tune note, a third or more away."""
    pool = {KEYS(k)+o for k in CHORDS[chord].split() for o in (0, 12, 24)}
    return sorted(k for k in pool if k < key-2)[-count:]


def compose():
    s = Sheet('b-kello', 'Kello', 26, 27, dict(opening=(1, 2), drop=(3, 10), winter=(11, 13), hush=(14, 15), count=(16, 19), midnight=(20, 25), tail=(26, 27)), swing=.09)
    s.hits = [(bar, step) for bar, step, *_ in COUNT]
    s.part('kick', 'kick', -17.5, low=30, hall=0, loose=0, group='drums')
    s.part('snare', 'snare', -19.5, .04, .08, loose=1.5, group='drums')
    s.part('hat', 'hat', -29, .3, .02, loose=1.8, group='drums')
    s.part('open', 'open', -26.5, .22, .03, loose=1.5, group='drums')
    s.part('shaker', 'shaker', -30, -.4, .03, loose=2.5, group='drums')
    s.part('crash', 'crash', -25, -.1, .1, loose=0, group='drums')
    s.part('tom', 'tom', -20, 0, .12, low=40, loose=1.5, group='drums')
    s.part('joint', 'joint', -25, .2, .12, low=45, loose=1.5, group='drums')
    s.part('points', 'click', -26, -.35, .14, loose=1.5, group='drums')
    s.part('bass', 'bass', -17.5, low=32, hall=0, pump=.45, loose=1.2, late=3, group='bass')
    s.part('motor', 'traction', -22, low=60, hall=0, pump=.55, loose=1, group='bass')
    s.part('guitar', 'guitar', -25, .4, .08, 200, .2, 2.5)
    s.part('clav', 'clav', -25, -.45, .05, 180, .2, 2.5)
    s.part('organ', 'organ', -27, 0, .1, 150, .35)
    s.part('violins', 'violins', -21.5, -.1, .2, 200, .15, 4)
    s.part('kantele', 'kantele', -24, -.3, .22, 200, .15, 3)
    s.part('air', 'air', -26, 0, .35, 150, loose=8)
    s.part('brass', 'brass', -17, .05, .14, 120, .08, 2.5, -2, 'tune')
    s.part('answer', 'lead', -20, .15, .14, 150, .08, 3, 3, 'tune')
    s.part('horn', 'horn', -21, -.3, .2, 90, .12, 5, 4, 'tune')
    s.part('glock', 'glock', -28, -.35, .3, 300, 0, 3, 0, 'tune')
    s.part('bell', 'bell', -20, .2, .22, 200, 0, 1.5, 0, 'effects')
    s.part('chime', 'chime', -25, -.25, .3, 200, 0, 2, 0, 'effects')
    s.part('far', 'bell', -32, .25, 1.3, 300, 0, 0, 0, 'effects')
    for name, level in (('hum', -36), ('contact', -20), ('spark', -23), ('riser', -26), ('impact', -21), ('relay', -33), ('gust', -30), ('ticket', -27)):
        s.part(name, 'fx-'+name, level, 0, .12, 35, loose=0, group='effects')

    # The driver's foot, once, and the machine answers.
    s.fx('hum', 1, 0, 30)
    s.line('bell', 1, '0:F5:8:56 2:F5:8:50')
    s.line('chime', 1, '8:F5:3:56 10:F5:3:50 12:C5:5:58')
    s.row('points', 1, '....4..3....4.35')
    s.line('bell', 2, '0:Ab5:8:58 2:Ab5:8:52')
    s.line('chime', 2, '4:F5:4:56 8:Eb5:2:58 10:F5:2:62 11:Ab5:3:66')
    s.row('points', 2, '....4..5.6.67...')
    s.row('kick', 2, '6...6...6.6.....')
    s.line('air', 1, '0:F4+C5:26:44')
    s.fx('riser', 1, 8, 20, -3)
    s.silence(2, 12, 13)
    s.line('bell', 2, '13:C5:1:88 14.5:C5:1.4:98')

    for bar, line in BASS.items():
        s.line('bass', bar, line)
        if 2 < bar < 11 or bar > 19:
            s.line('motor', bar, line, up=12, gain=.8)
        elif bar < 3:
            s.line('motor', bar, line, up=12)
    for bar, line in HOOK.items():
        names = FORM[bar].split()
        joy = bar > 19
        for token in line.split():
            step, name, length, touch, *mark = token.split(':')
            chord = names[int(float(step))*len(names)//16]
            top = KEYS(name)
            s.note('brass', bar, step, [*below(chord, top), top], float(length), int(touch), *mark)
            if joy:
                s.note('violins', bar, step, [top, top+12], float(length)*1.05, int(touch))
                s.note('glock', bar, step, [top+12], 2, int(touch))
        if not joy:  # The real bell rings the two strokes.
            s.line('bell', bar, ' '.join(':'.join(t.split(':')[:4]) for t in line.split()[:2]), gain=.8)
    for bar, line in ANSWER.items():
        s.line('answer', bar, line)
    for bar, names in FORM.items():
        names = names.split()
        for i, name in enumerate(names):
            start, wide = i*16//len(names), 16//len(names)
            keys = [KEYS(k) for k in CHORDS[name].split()]
            s.note('organ', bar, start, keys, wide*.92, 80)
            if bar in (7, 8, 9):  # Held above the chord, a countermelody in long notes.
                s.note('violins', bar, start, [keys[-1]+12, keys[1]+12], wide*.95, 74)
        for step, mark in enumerate('....7..x..7.8.x.' if bar % 2 else '..6.7..x....8.7.'):
            if mark == '.' or bar in (10, 25):
                continue
            keys = [KEYS(k) for k in CHORDS[names[step*len(names)//16]].split()][-3:]
            v = 45 if mark == 'x' else 11*int(mark)
            s.note('guitar', bar, step, [k+12 for k in keys], .8, v, mark if mark == 'x' else '')
            if mark != 'x':
                s.note('clav', bar, step, keys, .7, v)
    for bar, kit in {3: FLOOR, 4: FLOOR2, 5: FLOOR, 6: FILL, 7: FLOOR2, 8: FLOOR, 9: FLOOR2, 10: dict(kick='9.9.9.9.........', snare='9.9.9.9.......57', hat='6.6.6.6.........'),
                     20: FLOOR2, 21: FLOOR, 22: FLOOR2, 23: FLOOR | dict(kick='9...9...9..59.5.'), 24: FILL | dict(snare='....9..3.5679999'), 25: dict(kick='9.9.9...........', snare='9.9.9...........')}.items():
        s.kit(bar, **kit)
    for bar, db in ((3, 0), (7, -3), (11, -8), (20, 1), (22, -4), (23, -1), (25, 1)):
        s.fx('crash', bar, 0, 1, db)
    s.line('tom', 6, '11:C3:1:76 13:Bb2:1:84 14:G2:1:90')
    s.line('tom', 24, '11:Eb3:1:80 13:Db3:1:88 14:Bb2:1:94 15:Ab2:1:98')
    s.fx('contact', 3, 0, 6)
    s.fx('impact', 3, 0, 8)
    s.fx('ticket', 10, 9, 2)  # A pause for the ticket reader, deadpan.
    s.line('bell', 10, '12:F5:2:72 14:F5:2:66')

    # Winter: the same two strokes on the door chime, with frost on them.
    for bar, line in {11: '0:F5:3:80 2:F5:3:72 4:C5:5:78 8:Ab5:3:76 10:Ab5:3:68 12:Eb5:5:74', 12: '0:G5:3:76 2:G5:3:68 4:Eb5:5:74 8:Bb5:3:74 10:Bb5:3:66 12:G5:5:70',
                      13: '0:F5:3:70 2:F5:3:62 4:Db5:5:66 8:E5:3:62 10:E5:3:54 12:C5:5:56'}.items():
        s.line('chime', bar, line)
        s.line('glock', bar, line, up=12, gain=.75)
        s.kit(bar, kick='7.........5.....' if bar < 13 else '6...............', snare='........6.......' if bar < 13 else '........4.......', shaker='4.3.4.3.4.3.4.3.', points='...4..3......3..')
    for bar, chord in ((11, 'F4+Ab4+C5'), (12, 'Eb4+G4+Bb4')):
        s.line('air', bar, f'0:{chord}:15:66')
    s.line('air', 13, '0:Db4+F4+Ab4:7:62 8:E4+G4+Bb4:7:58')
    s.line('horn', 11, '4:C4:3.6:62 8:F4:7:68')
    s.line('horn', 12, '4:Bb3:3.6:60 8:Eb4:7:66')
    s.line('horn', 13, '0:Db4:7.4:64 8:C4:7:58')
    s.fx('gust', 10, 12, 24)

    # 23:59. Only the relay, and the bell from streets away.
    s.line('air', 14, '0:C4+G4:28:38')
    for bar in (14, 15):
        for step in (0, 4, 8, 12):
            s.fx('relay', bar, step, 2, 0 if step % 8 == 0 else -5)
    s.line('chime', 14, '4:F5:3:40 6:F5:3:34')
    s.line('chime', 15, '4:F5:3:36 6:F5:3:30')

    for i, (bar, step, top, inner, low) in enumerate(COUNT):
        v = 66+5*i
        long = 1 if i > 4 else 2
        keys = '+'.join([*inner.split(), top])
        s.line('brass', bar, f'{step}:{keys}:{2.4*long:.1f}:{v}')
        s.line('violins', bar, f'{step}:{top}:{3.6*long:.1f}:{v}', up=12)
        s.line('clav', bar, f'{step}:{keys}:1.4:{v}', up=-12)
        s.line('bell', bar, f'{step}:{top}:{5*long}:{v+8}')
        s.line('glock', bar, f'{step}:{top}:3:{v}', up=12)
        s.line('bass motor-0', bar, f'{step}:{low}:{3*long:.1f}:{v}')
        s.note('kick', bar, step, [], 1, v)
        s.note('snare', bar, step, [], 1, v-8)
        if i < 5:
            s.note('kick', bar, step+4, [], 1, v-22)
            s.note('points', bar, step+4, [], 1, 60)
            s.line('brass', bar, f'{step+7}:{keys}:.6:{v-26}')  # The upbeat pushes into the next number.
            for k in range(8-2*min(i, 3), 8):
                s.note('snare', bar, step+k, [], 1, 20+6*i+3*(k-4))
        else:
            s.note('open', bar, step+2, [], 1, 75)
            s.line('clav', bar, f'{step+2}:{keys}:.8:{v-14}', up=-12)
    s.fx('riser', 17, 8, 26, 0)
    s.silence(19, 12)

    s.fx('impact', 20, 0, 10, 2)
    s.fx('spark', 20, 0, 9)
    s.fx('spark', 23, 0, 8, -2)
    for bar, line in {20: '4:C4:3.7:92 8:Eb4:7.4:96', 21: '4:E4:3.7:94 8:G4:7.4:98', 22: '4:F4:3.7:94 8:Ab4:7.4:100', 23: '4:F4:3.7:96 8:Ab4:3.7:98 12:F4:3.7:96', 24: '0:F4:7.4:98 8:Eb4:3.7:98 12:G4:3.4:102', 25: '0:Ab3+Eb4:1.7:104 2:Ab3+Eb4:1.7:102 4:Ab3+C4+Eb4:10:106'}.items():
        s.line('horn', bar, line)
    for bar, peal in {20: 'Ab5 Eb5 C6 Ab5', 21: 'C6 G5 E5 Bb5', 22: 'Ab5 C6 F5 C6', 23: 'Db6 Ab5 F5 Ab5', 24: 'Db6 Bb5 Eb5 G5'}.items():
        for i, name in enumerate(peal.split()):
            s.line('bell', bar, f'{4*i}:{name}:4:{74 if i else 96}')
    # Lights over the whole town: the kantele has waited for this.
    for bar, strings in {20: 'Eb5 Ab5 C6 Eb6', 21: 'E5 G5 Bb5 C6', 22: 'Eb5 Ab5 C6 Eb6', 23: 'F5 Ab5 Db6 F6', 24: 'Db5 F5 Bb5 Db6/Eb5 G5 Bb5 Db6'}.items():
        for step, which in zip(range(16), (3, 1, 2, 0, 3, 1, 2, 1, 3, 0, 2, 1, 3, 2, 1, 2)):
            s.line('kantele', bar, f'{step}:{strings.split("/")[-(step > 7)].split()[which]}:2:{(92, 60, 72, 62)[step % 4]}')
    s.line('kantele', 25, '4:Ab4:6:82 5:C5:6:82 6:Eb5:6:84 7:Ab5:6:86 8:C6:6:90 10:Eb6:6:96')
    s.line('bell', 25, '0:Ab5:2:96 2:Ab5:2:92 4:Eb6:10:100')
    s.line('far', 26, '10:Ab5:16:90')
    s.rides = [(1, -2), (3, -2), (3, -.8), (7, -.8), (7, -.3), (11, -.3), (11, -1), (14, -2), (16, -2), (16, -3), (18.7, -1.2), (18.74, -2.2), (19.7, .3), (20, 1.8), (26, 1.8), (26, 0), (28, 0)]
    return s
