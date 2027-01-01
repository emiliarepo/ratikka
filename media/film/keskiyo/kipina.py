"""Kipinä, the spark. Broken beat at 21 pictures a beat, D minor that turns to D major at midnight.

The tune is A-D-E-F, a fourth and two steps up. The countdown climbs ten notes from A to C sharp, and midnight is the next.
"""
from desk import KEYS, Sheet

DRIVE = {  # bar: chord for the kantele (low to high), root, fifth and top of the cellos
    5: ('A4 D5 F5 A5', 'D3 A3 D4'), 6: ('A4 C5 F5 A5', 'F3 C4 F4'), 7: ('Bb4 D5 F5 Bb5', 'Bb2 F3 D4'), 8: ('G4 C5 E5 G5', 'C3 G3 E4'),
    9: ('A4 D5 F5 A5', 'D3 A3 F4'), 10: ('A4 C5 F5 A5', 'A2 F3 C4'), 11: ('Bb4 D5 G5 Bb5', 'G2 D3 Bb3'), 12: ('A4 C#5 E5 G5', 'A2 E3 C#4'),
    23: ('A4 D5 F#5 A5', 'D3 A3 F#4'), 24: ('B4 D5 F#5 B5', 'B2 F#3 D4'), 25: ('B4 D5 G5 B5', 'G2 D3 B3'), 26: ('A4 C#5 E5 A5', 'A2 E3 C#4'),
    27: ('A4 D5 F#5 A5', 'F#2 D3 A3'), 28: ('B4 D5 F#5 B5', 'B2 F#3 D4'), 29: ('B4 D5 E5 G5/A4 C#5 E5 G5', 'E3 B3 G3/A2 E3 C#4'), 30: ('A4 D5 F#5 A5', 'D3 A3 F#4')}
BASS = {5: '0:D2:5:96 6:D2:2:80 10:A1:2:84 12:C2:3:88', 6: '0:F1:5:98 6:F1:2:82 10:C2:2:84 12:A1:3:88',
        7: '0:Bb1:5:96 6:Bb1:2:80 10:D2:2:84 12:A1:1.6:84 14:Bb1:1.6:88', 8: '0:C2:5:98 6:C2:2:82 10:G1:2:84 12:C2:1.6:86 14:C#2:1.6:92',
        9: '0:D2:5:96 6:D2:2:80 10:D2:1.6:84 12:C2:3:88', 10: '0:A1:5:96 6:A1:2:80 10:C2:2:86 12:F1:3:90',
        11: '0:G1:5:98 6:G1:2:84 10:Bb1:2:88 12:D2:1.6:88 14:Bb1:1.6:94', 12: '0:A1:5:98 6:A1:2:86 8:A1:3:92 12:G1:2:88 14:E2:1.6:90',
        13: '0:Bb1:9:70 12:D2:3:60', 14: '0:C2:9:68 12:E2:3:60', 15: '0:G1:9:72 12:D2:3:62', 16: '0:A1:11:70',
        23: '0:D2:5:100 6:D2:2:88 10:A1:2:90 12:C#2:3:94', 24: '0:B1:5:100 6:B1:2:88 10:F#1:2:90 12:A1:3:94',
        25: '0:G1:5:100 6:G1:2:88 10:B1:2:92 12:D2:1.6:92 14:B1:1.6:98', 26: '0:A1:5:100 6:E2:2:90 10:A1:2:92 12:C#2:1.6:94 14:E2:1.6:96',
        27: '0:F#1:5:100 6:F#1:2:88 10:A1:2:92 12:D2:3:96', 28: '0:B1:5:100 6:B1:2:88 10:D2:2:92 12:F#2:3:94',
        29: '0:E2:4:100 4:B1:3:92 8:A1:4:100 12:C#2:3:98', 30: '0:D2:14:100'}
TUNE = {5: '0:A4:5.6:90 6:D5:5.6:95 12:E5:3.7:92', 6: '0:F5:7.6:100 8:E5:1.8:86 10:D5:1.8:86 12:C5:3.7:90',
        7: '0:D5:5.6:93 6:F5:3.7:95 10:E5:1.8:84 12:D5:3.7:88', 8: '0:E5:10:98 12:C5:1.8:82 14:G4:1.8:80',
        9: '0:A4:5.6:92 6:D5:5.6:96 12:E5:3.7:94', 10: '0:F5:5.6:98 6:G5:5.6:98 12:A5:3.7:102',
        11: '0:Bb5:7.6:108 8:A5:1.8:94 10:G5:1.8:92 12:F5:3.7:94', 12: '0:E5:5.6:100 6:F5:1.8:88 8:E5:3.7:94 12:C#5:3:90',
        # Opened up: where the minor tune fell back, this one goes on rising.
        23: '0:A4:5.6:98 6:D5:5.6:102 12:E5:3.7:100', 24: '0:F#5:7.6:106 8:E5:1.8:94 10:D5:1.8:94 12:C#5:3.7:97',
        25: '0:D5:5.6:100 6:G5:3.7:104 10:A5:1.8:96 12:B5:3.7:104', 26: '0:A5:11:106 12:E5:1.8:92 14:G5:1.8:96',
        27: '0:A5:5.6:104 6:D6:5.6:108 12:E6:3.7:106', 28: '0:F#6:5.6:114 6:E6:3.7:104 10:D6:1.8:98 12:B5:3.7:100',
        29: '0:B5:3.7:102 4:D6:3.7:106 8:C#6:3.7:104 12:E6:3.7:110', 30: '0:D6:14:112'}
HORNS = {6: '10:A3:1.8:84 12:C4:3.6:88', 8: '2:C4:1.8:88 4:E4:1.8:90 6:G4:5:96 12:E4:3.6:84', 10: '0:A3:5.6:80 6:C4:5.6:84 12:F4:3.6:90',
         11: '0:D4:7.6:92 8:G4:7.4:94', 12: '0:A3:5.6:88 8:G4:3.7:94 12:E4:3:92',
         23: '0:F#4+A4+D5:5.4:104 6:F#4:9:92', 24: '0:D4:7.6:92 8:F#4:7.4:94', 25: '0:B3:5.6:92 6:D4:5.6:94 12:G4:3.7:98', 26: '2:E4:1.8:96 4:A4:1.8:98 6:C#5:5:106 12:A4:3.7:98',
         27: '0:F#4:5.6:96 6:A4:9:100', 28: '0:D4:5.6:96 6:F#4:5.6:98 12:F#4:3.7:98', 29: '0:G4:7.6:100 8:E4:3.7:98 12:G4:3.7:102',
         30: '0:F#4:3.6:104 4:A4:9:102'}
ONE = dict(kick='9.9.......9.....', snare='....9..3.3..9..2', hat='7364736473647364', shaker='4536453645364536')
TWO = dict(kick='9.9.......99....', snare='....9..3.3..9.35', hat='7364736473647364', shaker='4536453645364536', open='..............6.')
LAST = dict(kick='9.9...9...9.....', snare='....9..3.4.69789', hat='73647364........', shaker='4536453645364536')
WIDE = dict(open='..7...7...7...7.', points='...4..3....4..5.')
# Ten notes up a scale of D. Under them the bass goes its own way.
COUNT = [(19, 0, 'A3', 'D3 F3', 'D2'), (19, 8, 'Bb3', 'D3 G3', 'G1'), (20, 0, 'C4', 'F3 A3', 'A1'), (20, 8, 'D4', 'F3 Bb3', 'Bb1'), (21, 0, 'E4', 'G3 C4', 'C2'),
         (21, 8, 'F4', 'A3 D4', 'D2'), (21, 12, 'G4', 'Bb3 E4', 'E2'), (22, 0, 'A4', 'A3 D4', 'F2'), (22, 4, 'B4', 'E4 G#4', 'G#1'), (22, 8, 'C#5', 'E4 G4', 'A1')]


def compose():
    s = Sheet('a-kipina', 'Kipinä', 21, 32, dict(opening=(1, 4), drop=(5, 12), winter=(13, 16), hush=(17, 18), count=(19, 22), midnight=(23, 30), tail=(31, 32)))
    s.hits = [(bar, step) for bar, step, *_ in COUNT]
    s.part('kick', 'kick', -18.5, low=30, hall=0, loose=0, group='drums')
    s.part('snare', 'snare', -18.5, .04, .07, loose=1.5, group='drums')
    s.part('hat', 'hat', -28, .3, .02, loose=1.8, group='drums')
    s.part('open', 'open', -29, .25, .03, loose=1.5, group='drums')
    s.part('shaker', 'shaker', -31, -.4, .03, loose=2.5, group='drums')
    s.part('crash', 'crash', -25, -.1, .1, loose=0, group='drums')
    s.part('tom', 'tom', -20, 0, .12, low=40, loose=1.5, group='drums')
    s.part('timpani', 'timpani', -20, -.15, .16, low=40, loose=1, group='drums')
    s.part('joint', 'joint', -23, 0, .15, low=45, loose=1.5, group='drums')
    s.part('points', 'points', -28, -.4, .15, loose=1.5, group='drums')
    s.part('bass', 'reese', -17.5, low=30, hall=0, pump=.5, loose=1, late=3, group='bass')
    s.part('cello', 'cello', -21.5, .1, .12, 110, .25, 3)
    s.part('kantele', 'kantele', -21, .3, .22, 160, .12, 3.5)
    s.part('air', 'air', -26, 0, .35, 150, loose=8)
    s.part('low', 'bow', -23, 0, .3, 60, loose=8)
    s.part('violins', 'violins', -18.5, -.12, .2, 180, .08, 4, -4, 'tune')
    s.part('under', 'violins', -22, .2, .2, 150, .08, 5, 0, 'tune')
    s.part('brass', 'brass', -19.5, .05, .16, 120, .08, 3, 0, 'tune')
    s.part('horn', 'horn', -21, .3, .25, 90, .12, 6, 4, 'tune')
    s.part('glock', 'glock', -28, -.35, .3, 300, 0, 3, 0, 'tune')
    s.part('bell', 'bell', -20.5, .2, .3, 200, 0, 2, 0, 'effects')
    s.part('far', 'bell', -30.5, -.25, 1.3, 300, 0, 0, 0, 'effects')
    for name, level in (('hum', -36), ('contact', -20), ('spark', -23), ('riser', -26), ('impact', -21), ('relay', -33), ('gust', -30), ('whoosh', -28)):
        s.part(name, 'fx-'+name, level, 0, .15, 35, loose=0, group='effects')

    # The rails, a low fifth, and the kantele asks the question once.
    s.fx('hum', 1, 0, 58)
    for bar in range(1, 5):
        s.row('joint', bar, '8.6.......7.5...' if bar < 4 else '8.6.....7.5.....', gain=.6+.1*bar)
    s.line('low', 1, '0:D3+A3:30:52')
    s.line('low', 3, '0:Bb2+F3:14:58')
    s.line('low', 4, '0:A2+E3:12:66')
    s.line('kantele', 1, '0:D4:3:46 6:A4:5.6:62 12:D5:3.7:66')
    s.line('kantele', 2, '0:E5:3.7:64 4:F5:7:74 11:E5:1:56 12:D5:3.7:62')
    s.line('kantele', 3, '0:Bb3:3:46 0:A4:5.6:66 6:D5:5.6:70 12:E5:3.7:70')
    s.line('kantele', 4, '0:A3:3:50 0:G5:5.6:80 6:F5:1.8:66 8:E5:5:76')
    s.line('bell', 3, '0:D5:10:50')
    for step, v in zip(range(4, 14), range(24, 84, 6)):
        s.line('cello', 4, f'{step}:A2:.8:{v}')
    s.fx('riser', 3, 8, 22, -3)
    s.silence(4, 14)

    for bar, (strings, low) in DRIVE.items():
        joy = bar > 20
        if bar == 30:
            continue
        for step, which, v in zip((0, 2, 3, 5, 6, 8, 10, 11, 13, 14), (3, 1, 2, 1, 3, 2, 1, 3, 0, 3), (92, 62, 74, 60, 90, 72, 62, 86, 60, 80)):
            s.line('kantele', bar, f'{step}:{strings.split('/')[-(step > 7)].split()[which]}:2:{v}', gain=1.08 if joy else 1)
        for step, which, v in zip(range(0, 16, 2), (0, 0, 1, 0, 2, 1, 0, 1), (96, 66, 74, 92, 78, 70, 92, 74)):
            s.line('cello', bar, f'{step}:{low.split("/")[-(step > 7)].split()[which]}:1.3:{v}', gain=1.05 if joy else 1)
    for bar, line in BASS.items():
        s.line('bass', bar, line)
    for bar, line in TUNE.items():
        joy = bar > 20
        s.line('violins under-12', bar, line)
        if bar in (9, 10, 11, 12) or joy:
            s.line('brass-12' if bar > 26 or not joy else 'brass', bar, line, gain=1 if joy else .84)
        if joy:
            s.line('glock', bar, line, up=0 if bar > 26 else 12)
            if bar < 27:
                s.line('violins', bar, line, up=12, gain=.85)
    for bar, line in HORNS.items():
        s.line('horn', bar, line)

    for bar, kit in {5: ONE, 6: TWO, 7: ONE, 8: TWO | dict(snare='....9..3.3.59.79'), 9: ONE | WIDE, 10: TWO | WIDE, 11: ONE | WIDE, 12: LAST,
                     23: ONE | WIDE, 24: TWO | WIDE, 25: ONE | WIDE, 26: LAST | dict(open='..7...7.........'), 27: ONE | WIDE, 28: TWO | WIDE,
                     29: LAST | dict(kick='9.9...9.9.9.9.9.')}.items():
        s.kit(bar, **kit)
    for bar, v in ((5, 90), (9, 70), (13, 45), (23, 100), (25, 60), (27, 100), (29, 70), (30, 100)):
        s.fx('crash', bar, 0, 1, 20*__import__('math').log10(v/100))
    s.line('tom', 12, '11:A2:1:80 13:G2:1:88 15:E2:1:94')
    s.line('tom', 26, '10:D3:1:78 11:C#3:1:82 13:B2:1:90 15:A2:1:96')
    for bar, line in {23: '0:D3:4:100 12:A2:3:80', 25: '0:G2:4:92', 26: '0:A2:4:92', 27: '0:F#2:4:100', 29: '8:A2:2:86 10:A2:1:80 12:A2:1:92 14:A2:1:98', 30: '0:D3:8:104 4:D3:2:60 8:D2:8:96'}.items():
        s.line('timpani', bar, line)
    s.fx('contact', 5, 0, 6)
    # A tram runs through the beat: its bogies on the threes, its bell on the call.
    for bar in (*range(5, 12), *range(23, 29)):
        s.row('joint', bar, '7.....6.5...4...' if bar % 2 else '7.....6.5..6....')
    for bar in (5, 9):
        s.line('bell', bar, '0:A5:5:80 6:D6:5:88 12:E6:4:84')
    s.fx('spark', 8, 4, 5)
    s.fx('contact', 9, 0, 5, -3)
    s.fx('impact', 5, 0, 10)

    # Winter: half as fast, the tune comes down like snow on wire and glass.
    s.row('joint', 12, '........6.4.....')
    for bar, chord in ((13, 'F4+A4+D5'), (14, 'E4+G4+D5'), (15, 'D4+F4+A4'), (16, 'E4+A4+D5')):
        s.line('air', bar, f'0:{chord}:15:{64 if bar < 16 else 56}')
        s.kit(bar, kick='7.........4.....' if bar < 16 else '6...............', snare='........6......1' if bar < 16 else '................', hat='3.2.3.2.3.2.3.2.' if bar < 16 else '2.2.2.2.........')
    snow = {13: '0:D6:4:78 4:A5:4:66 6:F5:2:50 8:F5:4:70 12:E5:4:62 14:A5:2:48', 14: '0:C6:4:76 4:G5:4:64 6:E5:2:48 8:E5:4:68 12:D5:4:60 14:G5:2:46',
            15: '0:Bb5:4:74 4:F5:4:62 6:D5:2:46 8:D5:4:66 12:A5:4:64 14:F5:2:46', 16: '0:E5:6:66 6:D5:6:58 12:A4:4:50'}
    for bar, line in snow.items():
        s.line('kantele', bar, line)
        s.line('glock', bar, line, up=12, gain=.7)
    s.line('horn', 13, '0:A3:5.6:62 6:D4:5.6:66 12:E4:3.7:64')
    s.line('horn', 14, '0:E4:11:66 12:D4:3.6:58')
    s.line('horn', 15, '0:D4:7.6:64 8:F4:7.4:66')
    s.line('horn', 16, '0:E4:11:60')
    s.fx('gust', 12, 12, 26)
    s.line('bell', 13, '0:D5:8:44')

    # 23:59. The relay of the clock, and two notes that do not dare the third.
    s.line('air', 17, '0:A4+E5:28:40')
    for bar in (17, 18):
        for step in (0, 4, 8, 12):
            s.fx('relay', bar, step, 2, 0 if step % 8 == 0 else -5)
    s.line('kantele', 17, '0:A4:7:46 8:D5:7:50')
    s.line('kantele', 18, '0:A4:7:42 8:D5:7:44')

    # Ten.
    for i, (bar, step, top, inner, low) in enumerate(COUNT):
        v = 66+5*i
        long = 1 if i > 4 else 2
        s.line('cello', bar, f'{step}:{"+".join([*inner.split(), top])}:{3.4*long**.5:.1f}:{v}')
        s.line('brass', bar, f'{step}:{"+".join([*inner.split(), top])}:{2.6*long**.5:.1f}:{v}')
        s.line('violins under-12', bar, f'{step}:{top}:{3.7*long:.1f}:{v}', up=12)
        s.line('bell', bar, f'{step}:{top}:{5*long}:{v+8}', up=12)
        s.line('kantele', bar, f'{step}:{top}:4:{v}', up=12)
        s.line('bass', bar, f'{step}:{low}:{3.4*long:.1f}:{v}')
        s.line('timpani', bar, f'{step}:{"D3" if i % 2 == 0 else "A2"}:3:{v}')
        s.note('kick', bar, step, [], 1, v)
        s.note('snare', bar, step, [], 1, v-12)
        if i < 5:
            # What fills the gap grows: a tick, then a bow that hurries.
            s.note('points', bar, step+4, [], 1, 70)
            for k in range(8-2*min(i, 3)-(i > 3), 8):
                s.line('cello', bar, f'{step+k}:{top}:.8:{40+5*i+5*(k-4)}')
                s.note('snare', bar, step+k, [], 1, 22+6*i+3*(k-4))
        else:
            s.note('hat', bar, step+2, [], 1, 70)
            s.line('cello', bar, f'{step+2}:{top}:1:{v-14}')
    s.fx('riser', 20, 8, 28, 0)
    s.silence(22, 12)

    s.fx('impact', 23, 0, 12, 2)
    s.fx('spark', 23, 0, 12)
    s.fx('spark', 27, 0, 10, -2)
    s.fx('whoosh', 26, 8, 12)
    # The bells of every tram in town.
    for bar, peal in {23: 'D5 A5 F#5 D6', 24: 'F#5 B5 D6 B5', 25: 'D6 B5 G5 D5', 26: 'C#6 A5 E5 A5', 27: 'D6 A5 F#5 D6', 28: 'D6 B5 F#5 B5', 29: 'G5 B5 A5 C#6'}.items():
        for i, name in enumerate(peal.split()):
            s.line('bell', bar, f'{4*i}:{name}:5:{78 if i else 96}')
    s.line('kantele', 30, '0:D4:4:90 1:A4:4:84 2:D5:4:86 3:F#5:4:88 4:A5:6:92 6:D6:8:96')
    s.line('low', 30, '0:D3+A3+F#4:16:86')
    s.line('cello', 30, '0:D3+A3:6:100')
    s.kit(30, kick='9...............', snare='9...............')
    for step, name in ((0, 'D6'), (2, 'A5'), (4, 'F#5'), (6, 'D5'), (8, 'F#5'), (10, 'A5'), (12, 'D6')):
        s.line('bell', 30, f'{step}:{name}:6:{92-3*step}')
    s.line('far', 32, '0:D6:16:100')
    s.rides = [(1, 0), (5, 0), (5, .5), (13, .5), (13, -1), (17, -2), (19, -2), (19, -3), (21.7, -.8), (21.74, -2.7), (22.4, -1.2), (22.7, .8), (23, 1.8), (31, 1.8), (31, 0), (33, 0)]
    return s
