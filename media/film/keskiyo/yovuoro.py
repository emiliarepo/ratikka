"""Yövuoro, the night shift: a humppa with a straight face, 61 bars, 113.87 seconds. The form is in form.py.

The last tram of the year. Its driver whistles a tune, the town picks it up, the weather pushes it about, winter makes a
music box of it, and at 23:59 the driver has forgotten how it goes on. At midnight everybody knows.
The tune turns around E and its lower neighbour. The countdown ends on that neighbour, over G seven with a sharp fifth,
so that midnight begins on the first note. C major is kept for the stations and for midnight.
"""
from desk import KEYS, Sheet
from form import BARS, HITS, PARTS, PICTURES, SILENCE, STOP

CHORDS = dict(Am='A3 C4 E4', E='G#3 B3 D4', A='G3 C#4 E4', AM='A3 C#4 E4', Dm='A3 D4 F4', C='G3 C4 E4', C7='G3 Bb3 E4', F='A3 C4 F4', Fm='Ab3 C4 F4',
              G='G3 B3 F4', D='A3 C4 F#4', Bdim='G#3 B3 F4')
FORM = {5: 'Am', 6: 'E', 7: 'E', 8: 'Am', 9: 'A', 10: 'Dm', 11: 'F', 12: 'C', 13: 'G', 14: 'C E', 15: 'Am E', 16: 'Am', 17: 'Am', 18: 'Dm', 19: 'Dm', 20: 'E',
        21: 'Am', 22: 'Bdim', 24: 'AM', 30: 'C', 31: 'F', 32: 'D G', 33: 'E', 34: 'Am', 52: 'C', 53: 'F', 54: 'G', 55: 'C7 F Fm', 56: 'C', 57: 'F G', 58: 'C'}
SPLIT = {24: [('AM', 0), ('G', 12)], 55: [('C7', 0), ('F', 8), ('Fm', 12)]}
FIRST = '0:E5:2.7:92 3:D#5:.8:78 4:E5:1.8:86 6:A5:1.8:90 8:C6:2.7:98 11:B5:.8:82 12:A5:3.6:90'
SECOND = '0:G#5:1.8:88 2:A5:1.8:84 4:B5:3.6:94 8:E5:5.2:88'
THIRD = '0:D5:2.7:91 3:C#5:.8:77 4:D5:1.8:85 6:G#5:1.8:90 8:B5:2.7:97 11:A5:.8:82 12:G#5:3.5:89'
TUNE = {  # The right hand of the accordion.
    5: FIRST, 6: SECOND, 7: THIRD, 8: '0:A5:1.8:89 2:B5:1.8:87 4:C6:3.6:97 8:A5:5.2:88',
    9: '0:E5:2.7:94 3:D#5:.8:80 4:E5:1.8:87 6:A5:1.8:92 8:C#6:2.7:100 11:D6:.8:88 12:E6:3.6:106', 10: '0:D6:2.7:101 3:C#6:.8:85 4:D6:1.8:92 6:A5:1.8:87 8:F5:5.2:92',
    11: '0:F5:.9:88 1:E5:.9:78 2:F5:.9:84 3:G5:.9:80 4:A5:1.7:92 6:C6:1.7:94 8:A5:1.7:88 10:F5:1.7:84 12:C5:3.4:86', 12: '0:E5:.9:88 1:D5:.9:78 2:E5:.9:84 3:F5:.9:80 4:G5:1.7:92 6:C6:1.7:96 8:G5:5.2:88',
    13: '0:G5:2.5:86 3:F#5:.7:74 4:G5:1.5:82 6:B5:1.5:86 8:D6:2.5:94 11:C6:.7:80 12:B5:3.2:86', 14: '0:C6:2.5:92 3:B5:.7:78 4:C6:1.5:86 6:G5:1.5:82 8:G#5:1.5:88 10:B5:1.5:86 12:E5:3.2:84',
    15: '0:E5:1.7:86 2:A5:1.7:88 4:C6:1.7:95 6:A5:1.7:86 8:B5:1.7:93 10:A5:.8:82 11:G#5:.8:80 12:F#5:1.7:86 14:G#5:1.7:91', 16: '0:A5:1.5:97 2:E5:1.5:85 4:A5:2:102',
    17: '0:E5:2.7:93 3:D#5:.8:79 4:E5:1.8:86 6:A5:1.5:93', 18: '0:A5:2.7:96 3:G#5:.8:81 4:A5:1.8:89 6:D6:1.5:97',
    22: '0:F5:2.6:92 3:G#5:2.6:95 6:B5:2.6:98 9:D6:2.6:102 12:B5:1.7:95 14:D6:1.7:104',
    24: '0:E5:2.7:92 3:D#5:.8:78 4:E5:1.8:86 6:A5:1.8:91 8:C#6:2.7:99 11:A5:.8:82 12:B5:3.6:93',
    30: '0:E5:2.8:100 3:D#5:.9:85 4:E5:1.8:92 6:G5:1.8:96 8:C6:5.4:104 14:B5:1.8:92', 31: '0:A5:1.8:94 2:Bb5:1.8:90 4:C6:3.6:100 8:A5:5.4:95 14:F5:1.8:88',
    32: '0:F#5:2.8:95 3:E5:.9:82 4:F#5:1.8:90 6:A5:1.8:94 8:B5:2.8:100 11:C6:.9:88 12:D6:3.5:103', 33: '0:E6:2.8:106 3:D6:.9:90 4:C6:1.7:97 14:B5:1.7:95',
    34: '0:A5:2.7:93 3:G#5:.8:78 4:A5:1.8:84 6:E5:1.8:78 8:C5:3.6:74 12:E5:3.4:66',
    52: '0:E5:2.8:106 3:D#5:.9:91 4:E5:1.9:98 6:G5:1.9:102 8:C6:5.7:111 14:B5:1.9:99', 53: '0:A5:1.9:102 2:Bb5:1.9:97 4:C6:3.8:107 8:A5:5.7:104 14:F5:1.9:96',
    54: '0:D5:2.8:102 3:C#5:.9:89 4:D5:1.9:97 6:G5:1.9:101 8:B5:2.8:107 11:C6:.9:96 12:D6:3.8:109', 55: '0:E6:3.8:112 4:D6:1.9:104 6:C6:1.9:101 8:A5:3.8:105 12:Ab5:3.8:102',
    56: '0:G5:2.8:104 3:F#5:.9:91 4:G5:1.9:99 6:C6:1.9:104 8:E6:5.6:113 14:D6:1.9:102', 57: '0:F6:3.8:118 4:E6:1.9:105 6:D6:1.9:101 8:B5:2.8:106 11:A5:.9:93 12:G5:1.9:98 14:B5:1.9:104',
    58: '0:C6:3.7:111 4:G5:1.8:96 6:B5:1.8:101 8:C6:3.6:112'}
BASS = {4: '10:E2:1.5:66 12:F#2:1.5:74 14:G#2:1.5:84',
        5: '0:A2:2.5:97 4:E2:2.5:86 8:A2:2.5:92 12:E2:2.5:84', 6: '0:B2:2.5:95 4:E2:2.5:86 8:G#2:2.5:92 12:E2:2.5:86', 7: '0:B2:2.5:95 4:E2:2.5:86 8:D3:2.5:93 12:E2:2.5:86',
        8: '0:A2:2.5:97 4:E2:2.5:86 8:A2:1.7:92 10:G2:1.5:82 12:A2:1.7:87 14:B2:1.5:89', 9: '0:C#3:2.5:99 4:A2:2.5:88 8:E2:2.5:93 12:C#3:2.5:89', 10: '0:D3:2.5:99 4:A2:2.5:88 8:D3:1.7:93 10:C3:1.5:84 12:A2:1.7:88 14:G2:1.5:88',
        11: '0:F2:2.5:97 4:C3:2.5:88 8:F2:2.5:92 12:A2:1.7:88 14:G2:1.5:86', 12: '0:C3:2.5:97 4:G2:2.5:87 8:C3:2.5:92 12:A2:1.7:87 14:F2:1.5:86', 13: '0:G2:2.2:93 4:D3:2.2:84 8:B2:2.2:90 12:G2:2.2:84',
        14: '0:C3:2.2:94 4:G2:2.2:84 8:E2:2.2:91 12:G#2:2.2:87', 15: '0:E2:2.5:96 4:A2:2.5:87 8:E2:2.5:93 12:B2:1.7:88 14:G#2:1.5:90', 16: '0:A2:1.7:99 2:E2:1.7:90 4:A2:2:101 8:A2:2:68 10:E3:1.5:62 12:C3:1.5:72 14:B2:1.5:84',
        17: '0:A2:2.5:97 4:E2:2.5:87 8:A2:2.5:93 12:C3:1.7:88 14:B2:1.5:91', 18: '0:D3:2.5:98 4:A2:2.5:88 8:D3:2.5:94 12:F2:1.7:89 14:A2:1.5:90',
        19: '0:D3:2:78 4:A2:2:68 8:D3:2:74 12:F2:2:70', 20: '0:E2:2:78 4:B2:2:68 8:G#2:2:74 12:E2:2:70', 21: '0:A2:2:78 4:E2:2:68 8:A2:2:75 12:E2:1.5:72 14:A2:1.5:78',
        22: '0:B2:2.5:96 3:D3:2.5:92 6:F2:2.5:96 9:G#2:2.5:98 12:B2:1.7:96 14:F2:1.7:100', 23: '0:E2:3:104 5.3:E2:1.2:82 12:E2:1.6:88 14:G#2:1.5:92',
        24: '0:A2:2.5:97 4:E2:2.5:87 8:C#3:2.5:93 12:G2:1.7:90 14:B2:1.5:92',
        30: '0:C3:2.6:100 4:G2:2.6:90 8:C3:2.6:96 12:E2:1.7:91 14:E3:1.5:88', 31: '0:F2:2.6:100 4:C3:2.6:90 8:F2:2.6:96 12:A2:1.7:91 14:C3:1.5:89', 32: '0:D3:2.6:100 4:A2:2.6:90 8:G2:2.6:96 12:B2:2.6:91',
        33: '0:E2:2.6:101 4:G#2:2:93', 34: '0:A2:2.5:93 4:E2:2.5:80 8:A2:2.5:74 12:E2:2.5:64',
        41: '0:D2:6:60 8:A2:6:54', 42: '0:F2:6:60 8:C2:6:56', 43: '0:B2:7:54',
        52: '0:C3:2.8:102 4:G2:2.8:93 8:C3:2.8:99 12:E2:1.8:95 14:E3:1.6:91', 53: '0:F2:2.8:102 4:C3:2.8:93 8:F2:2.8:98 12:A2:1.8:94 14:F2:1.6:92', 54: '0:B2:2.8:102 4:G2:2.8:93 8:D3:2.8:99 12:G2:1.8:94 14:B2:1.6:95',
        55: '0:C3:2.8:103 4:Bb2:2.8:96 8:A2:2.8:100 12:Ab2:2.8:102', 56: '0:G2:2.8:104 4:C3:2.8:94 8:G2:2.8:100 12:E2:1.8:95 14:G2:1.6:95', 57: '0:F2:2.8:105 4:A2:2.8:96 8:G2:1.8:102 10:D3:1.6:93 12:B2:1.8:98 14:G2:1.6:97',
        58: '0:C3:2.8:106 4:G2:1.8:95 6:G2:1.6:90 8:C3:2:105 12:G2:1.8:98 14:C2:2:110'}
# The trombone answers where the tune rests, and slides where a long tram bends.
TROMBONE = {6: '8:E3:.9:70 9:G#3:.9:76 10:B3:1.6:84 12:E4:2.6:92:s', 7: '10:B3:1.4:74 12:E4:1.3:84:s 13.5:B3:2:78:s', 8: '8:A3:1.6:78 10:E4:1.6:84 12:C4:2.8:90:s', 10: '8:D4:1:82 9:E4:.9:80 10:F4:1.6:92 12:A3:2.8:86:s',
            12: '8:E4:1.6:82 10:C4:1.6:80 12:G3:3:88:s', 15: '0:A3:3.5:72 4:E4:3.5:78 8:D4:3.5:80 12:B3:3.2:82', 16: '10:A3:1:66 12:E4:3.4:84:s',
            17: '6:A3:1.8:80 8:E4:5:98:s', 18: '6:D4:1.8:82 8:A4:5:104:s', 20: '8:B3:3.5:58 12:G#3:3:54:s', 23: '0:E4:1.4:104 1.6:A2:5:84:s',
            24: '8:E4:1.7:76 10:C#4:1.7:76 12:D4:3.2:86:s', 30: '8:G3:1.6:84 10:C4:1.6:88 12:E4:2.6:96:s', 31: '8:F3:1.6:82 10:A3:1.6:86 12:C4:2.6:94:s', 32: '4:A3:2:82 6:F#3:1.8:84 8:G3:3:92 12:F4:3.2:98:s',
            52: '8:E4:3.8:96 12:G4:3:100:s', 53: '4:F4:3.6:94 8:C4:1.8:92 10:F4:1.8:94 12:A4:3.3:102:s', 54: '0:F4:3.8:94 4:D4:3.8:92 8:G4:3.8:98 12:F4:3.3:100:s', 56: '8:C4:1.8:96 10:E4:1.8:98 12:G4:3.3:104:s'}
HUMPPA = dict(kick='7...5...7...5...', tap='..7...6...7...5.', swish='4...3...4...3...')
GALLOP = dict(kick='9...9...9...9...', snare='3.8.3379337.3389', open='..6...5...6...5.', hat='6354635463546354', shaker='4635463546354635')
COUNT = [('C4', 'E3 A3', 'A2'), ('D4', 'E3 B3', 'G#2'), ('E4', 'G3 C4', 'G2'), ('F4', 'A3 D4', 'F2'), ('G4', 'B3 E4', 'E2'),
         ('A4', 'C4 F4', 'F2'), ('B4', 'D4 G4', 'G2'), ('C5', 'D4 F4', 'Ab2'), ('D5', 'F4 B4', 'B2'), ('D#5', 'F4 B4', 'G2')]


def chord_at(bar, step):
    if bar in SPLIT:
        return [name for name, start in SPLIT[bar] if start <= step][-1]
    names = FORM[bar].split()
    return names[int(step)*len(names)//16]


def below(chord, key, count):
    pool = {KEYS(k)+o for k in CHORDS[chord].split() for o in (0, 12, 24)}
    return sorted(k for k in pool if k < key-2)[-count:]


def band(s):
    d = 'drums'
    s.part('kick', 'kick', -20, low=30, hall=0, loose=0, group=d)
    s.part('snare', 'snare', -20.5, .04, .1, loose=2, group=d)
    s.part('tap', 'tap', -23, .1, .08, loose=3, group=d)
    s.part('swish', 'swish', -30, -.2, .05, loose=5, group=d)
    s.part('hat', 'hat', -29, .3, .02, loose=1.8, group=d)
    s.part('open', 'open', -27.5, .22, .03, loose=1.5, group=d)
    s.part('shaker', 'shaker', -30, -.4, .03, loose=2.5, group=d)
    s.part('crash', 'crash', -24, -.1, .1, loose=0, group=d)
    s.part('timpani', 'timpani', -19, -.1, .16, low=40, loose=1.5, group=d)
    s.part('joint', 'joint', -20.5, .2, .15, low=45, loose=1.5, group=d)
    s.part('points', 'points', -21.5, -.4, .15, loose=1.5, group=d)
    s.part('heel', 'heel', -23, .25, .2, 60, loose=4, group=d)
    s.part('bass', 'upright', -18, low=35, hall=.03, pump=.2, loose=3, late=2, group='bass')
    s.part('tuba', 'horn', -22, .05, low=38, hall=.08, pump=.2, loose=3, group='bass')
    s.part('pah', 'accordion', -23, -.3, .1, 150, .1, 3.5, bellows=True)
    s.part('kantele', 'kantele', -24, .35, .25, 160, 0, 4)
    s.part('air', 'air', -26, 0, .35, 150, loose=8)
    s.part('bows', 'bow', -22, .2, .3, 110, loose=8)
    s.part('violins', 'violins', -19.5, -.12, .2, 180, .08, 4.5, -2, 'tune')
    s.part('run', 'violins', -20, .3, .18, 180, .08, 3, 0, 'tune')
    s.part('reeds', 'accordion', -18, .15, .13, 150, .05, 4.5, 0, 'tune', bellows=True)
    s.part('solo', 'solo', -22, .12, .25, 150, 0, 7, 0, 'tune', bellows=True)
    s.part('brass', 'brass', -20, .05, .16, 110, .08, 3.5, 0, 'tune')
    s.part('squall', 'squall', -20, 0, .22, 110, .05, 0, group='tune')
    s.part('trombone', 'trombone', -20, -.28, .14, 90, .05, 6, group='tune')
    s.part('horn', 'horn', -21, .3, .25, 90, .1, 6, 3, 'tune')
    s.part('whistler', 'whistler', -23, -.1, .22, 300, 0, 9, group='tune', squeeze=1.5)
    s.part('inhale', 'inhale', -38, -.1, .1, 300, loose=0, group='effects')
    s.part('glock', 'glock', -27.5, -.35, .28, 300, 0, 3, 0, 'tune')
    s.part('box', 'box', -24.5, -.15, .22, 300, 0, .8, 0, 'tune')
    s.part('bell', 'bell', -21, .2, .25, 200, 0, 1.5, 0, 'effects')
    s.part('beep', 'chime', -26, -.3, .12, 300, loose=0, group='effects')
    s.part('bicycle', 'bicycle', -25, .35, .12, 800, loose=2, group='effects')
    s.part('signal', 'signal', -23, -.35, .25, 150, loose=0, group='effects')
    s.part('far', 'bell', -36, .25, 1.3, 300, 0, 0, 0, 'effects')
    for name, level in dict(doors=-25, contact=-18, spark=-24, riser=-28, impact=-21, relay=-32, gust=-21, hum=-38, rain=-33, run=-26, whoosh=-26, ticket=-22,
                            metro_joint=-14, tunnel=-20, breaker=-20).items():
        s.part('fx-'+name, 'fx-'+name, level, 0, .14, 35, loose=0, group='effects', squeeze=1)


def compose():
    s = Sheet('yovuoro', 'Yövuoro', PICTURES, BARS, PARTS, swing=.05)
    s.hits = [(bar, (oompah-1)*4) for bar, oompah in HITS]
    s.accents = []
    band(s)
    s.silence(STOP[0][0], STOP[0][1], STOP[1][1], tail=.45)
    s.silence(SILENCE[0][0], SILENCE[0][1])

    def sound(part, bar, step, text, *args, **more):
        """A sound of the railway that the picture may want to meet."""
        s.accents.append((text, bar, step))
        if args and isinstance(args[0], str) and ':' in args[0]:
            s.line(part, bar, *args, **more)
        elif part == 'joint' or part == 'points':
            s.row(part, bar, '.'*step+args[0]+'.'*(16-step-len(args[0]))) if isinstance(args[0], str) else s.note(part, bar, step, [], 1, *args)
        else:
            s.fx('fx-'+part, bar, step, *args)

    stones(s, sound)
    bass(s)
    tune(s)
    oompah(s)
    travel(s, sound)
    weather(s, sound)
    stations(s, sound)
    october(s, sound)
    winter(s, sound)
    countdown(s, sound)
    midnight(s, sound)
    s.rides = [(1, 1), (4, 1), (4.6, 0), (5, .3), (9, .3), (9, .8), (17, .8), (19, 0), (19, -.5), (22, 0), (22, .2), (23, .2), (23, .8), (25, .5), (25, -.6), (28, -.6), (29.7, .2), (30, .3), (34, .6), (35, -1), (39, -1), (39, -.5), (43, -.5), (45, -3),
               (48, -3), (50.7, -1.3), (50.74, -2.6), (51.4, -1.2), (51.7, .2), (52, 1.1), (59, 1.1), (59, 0), (BARS+1, 0)]
    s.space = [(1, -12), (4, -12), (5, -60), (24.9, -60), (25, 1), (29.9, 1), (30, -60), (32, -60), (32, -4), (32.99, -4), (33, -60), (35, -60), (35, -10), (45, -10), (48, -60), (58.9, -60), (59, -4), (BARS+1, -4)]
    return s


def stones(s, sound):
    """One: a wet street, and somebody who whistles because nobody is there."""
    s.fx('fx-hum', 1, 0, 58)
    s.fx('fx-rain', 1, 0, 50, -5)
    s.note('inhale', 1, 0, [], 1.6, 60)
    s.phrase('whistler', 1, '2:E5:1.5:60 3.2:D#5:.8:50 4:E5:1.9:60 6:A5:2:66 8:C6:3:74 11.2:B5:.8:60 12:A5:3.3:68', up=12)
    s.phrase('whistler', 2, '0.4:G#5:1.7:62 2:A5:2:64 4:B5:3.6:72 8:E5:4.4:62', up=12)
    s.note('inhale', 2, 14, [], 1.7, 50)
    s.phrase('whistler', 3, '0:D5:2.8:64 3:C#5:.9:52 4:D5:1.9:62 6:G#5:2:68 8:B5:3:76 11:A5:.9:62 12:G#5:3.6:70', up=12)
    s.phrase('whistler', 4, '0:A5:1.8:66 2:B5:1.9:66 4:C6:3.3:74', up=12)
    for bar, step, note, v in ((1, 5, 'A4', 34), (1, 13, 'E5', 30), (2, 3, 'B4', 36), (2, 11, 'G#4', 32), (3, 6, 'D5', 36), (3, 15, 'E4', 30)):
        s.line('kantele', bar, f'{step}:{note}:3:{v}')  # Drops from the wire.
    sound('joint', 2, 8, 'rail joints, far', '3.2')
    sound('joint', 3, 0, 'rail joints, nearer', '4.3.....5.4.....')
    sound('doors', 4, 0, 'doors open', 3.5)
    sound('bell', 4, 8, 'one bell', '8:E5:4:70')
    s.note('pah', 4, 8, [KEYS(k) for k in ('G#3', 'B3', 'D4')], 1.6, 30)
    for step, v in ((10, 50), (12, 60), (14, 74)):
        s.note('pah', 4, step, [KEYS(k) for k in ('G#3', 'B3', 'D4')], 1.1, v)
    s.row('tap', 4, '..........3.4.6.')


def bass(s):
    for bar, line in BASS.items():
        s.line('bass', bar, line)
        if bar > 51:
            s.line('tuba', bar, line)
        elif bar in (9, 10, 30, 31, 32, 33):
            s.line('tuba', bar, line, gain=.85)


def tune(s):
    for bar, line in TUNE.items():
        joy = bar > 51
        for token in line.split():
            step, name, length, touch = token.split(':')
            top, chord, step, length, touch = KEYS(name), chord_at(bar, float(step)), float(step), float(length), int(touch)
            full = joy or bar in (30, 32, 33)
            second = bar in (*range(9, 13), 15, 16, 17, 18, 22, 24, 31)
            under = below(chord, top, 2 if full else 1) if (full or second) and length > 1 else []
            s.note('reeds', bar, step, [*under, top], length, touch)
            if joy:
                s.note('violins', bar, step, [top, top+12] if top < KEYS('D6') else [top-12, top], length*1.05, touch)
            if joy or bar == 30:
                s.note('brass', bar, step, [k-12 for k in [*under, top]], length, touch)
            if joy or bar == 31:
                s.note('glock', bar, step, [top+12 if top < KEYS('D6') else top], 2, touch)
            if bar == 31:
                s.note('violins', bar, step, [top, top+12], length, touch-8)
            if bar == 32:  # Deep in the rock the tune is down here.
                s.note('tuba', bar, step, [top-24], length, touch)
    for bar, line in TROMBONE.items():
        s.phrase('trombone', bar, line)


def oompah(s):
    """The left hand. The second pah of each pair is a little shorter and softer, and turns the chord over."""
    for bar in FORM:
        for i, step in enumerate((2, 6, 10, 14)):
            if (bar == 58 and step > 2) or (bar == 16 and step == 6) or bar == 22 or (bar == 34 and step > 10):
                continue
            keys = [KEYS(k) for k in CHORDS[chord_at(bar, step)].split()]
            if i % 2:
                keys = [*keys[1:], keys[0]+12] if keys[0] < KEYS('Ab3') else [keys[-1]-12, *keys[:-1]]
            soft = .62 if bar in (19, 20, 21) or (bar == 16 and step > 6) else (1, .9, .78, .64)[i] if bar == 34 else 1.35 if bar > 51 else 1
            s.note('pah', bar, step, keys, (1.2, .95, 1.1, .9)[i], (85, 73, 81, 70)[i], gain=soft)


def travel(s, sound):
    """Two: six ways through the town, two bars each. Each brings its own instrument, and nobody remarks on it."""
    for bar in range(5, 16):
        s.kit(bar, **HUMPPA)
    for bar in (9, 10, 11, 12):
        s.kit(bar, shaker='3425342534253425', snare='....2..2....2.23' if bar < 11 else '2.22.222.22.2222')
    s.row('tap', 8, '...........4.5.6')
    # City tram.
    sound('bell', 5, 0, 'tram bell', '0:E6:4:76')
    sound('joint', 5, 0, 'rail joints', '6.5.....4.3.....')
    sound('points', 6, 4, 'points', 80)
    sound('joint', 6, 0, 'rail joints', '6.5.........5.4.')
    # Light rail: its crossing bell, and the trombone goes round the bend.
    for bar in (7, 8):
        for step in range(0, 8 if bar == 7 else 4, 2):
            s.line('bell', bar, f'{step}:B5:1:{58 if step % 4 else 66}')
    s.accents.append(('crossing bell, once an eighth', 7, 0))
    sound('joint', 8, 0, 'long tram over a joint', '6.5.4.3.........')
    # Metro: three warning notes, doors, and it goes.
    for step in (8, 10, 12):
        s.line('beep', 8, f'{step}:A5:1.2:{80-step}')
    s.accents.append(('Metro door warning, three notes', 8, 8))
    sound('metro_joint', 9, 0, 'Metro over a joint', 3)
    sound('metro_joint', 9, 8, 'Metro over a joint', 3, -2)
    sound('metro_joint', 10, 0, 'Metro over a joint', 3)
    s.fx('fx-tunnel', 9, 0, 14, -2)
    # Commuter train: the horn has the right chord, by luck. Another train goes by.
    sound('signal', 10, 12, 'train horn', '12:C4+F4:3.2:84')
    sound('run', 12, 0, 'another train goes by', 8)
    s.row('joint', 11, '5.5.4.4.5.5.4.4.')
    s.row('joint', 12, '5.5.4.4.5.5.4.4.')
    # Bicycle: lighter, and the whistle comes along.
    for bar in (13, 14):
        s.phrase('whistler', bar, TUNE[bar], up=12, gain=.72)
        s.kit(bar, shaker='2.3.2.3.2.3.2.3.')
    for bar, step, v in ((12, 14, 84), (14, 12, 70)):
        s.note('bicycle', bar, step, [], 1, v)
        s.accents.append(('bicycle bell', bar, step))
    # On foot: the band goes on tiptoe, and lets the shoes lead.
    for bar, steps in ((15, (0, 4, 8, 12)), (16, (0, 2, 4, 8, 10, 12, 14))):
        for i, step in enumerate(steps):
            s.note('heel', bar, step, [], 1, 88-10*(i % 2))
    s.accents.append(('footsteps, one each oom', 15, 0))
    s.kit(16, kick='8.7.9...........', tap='8.7.9.....4...5.', snare='....6...........')
    s.line('violins', 9, '0:G4:7.4:60 8:A4:7.4:64')
    s.line('violins', 10, '0:F4:7.4:64 8:D5:7.4:68')
    s.line('violins', 11, '0:C5:7.4:66 8:F5:7.4:68')
    s.line('violins', 12, '0:E5:7.4:68 8:D5:3.6:64 12:C5:3.4:62')
    s.fx('crash', 5, 0, 1, -8)
    s.fx('crash', 9, 0, 1, -5)


def weather(s, sound):
    """Three: wind in the brass, rain in the brushes, and a storm that the band does not mention afterwards."""
    for bar in (17, 18, 24):
        s.kit(bar, **HUMPPA)
        s.kit(bar, shaker='3425342534253425')
    for bar, chord, v in ((17, 'E3 A3 C4 E4', 88), (18, 'F3 A3 D4 F4', 104)):
        s.note('squall', bar, 7.5, [KEYS(k) for k in chord.split()], 8.3, v)
        sound('gust', bar, 8, 'gust', 9, -3 if bar == 17 else 0)
        s.row('snare', bar, '........22345654')
    s.line('run', 18, '8:D5:.9:74 9:E5:.9:78 10:F5:.9:82 11:G5:.9:86 12:A5:.9:90 13:Bb5:.9:86 14:A5:.9:80 15:G5:.9:72')
    # Wipers: one stroke each oom-pah, there and back.
    for bar in (19, 20, 21):
        for step in (0, 4, 8, 12):
            s.note('swish', bar, step, [], 3.6, 92 if step % 8 == 0 else 70)
        s.kit(bar, kick='5.......5.......', tap='..3...2...3...2.')
    s.accents.append(('wipers, one stroke each oom-pah', 19, 0))
    for bar, line in ((19, '0:D5:2:74 3:C#5:1:58 4:D5:2:66 6:F5:2:72 8:A5:2:80 11:G#5:1:60 12:A5:3:70 13:D6:2:46 15:F5:2:44'), (20, '1:B4:2:44 3:E5:2:46 5:D6:2:44 7:B5:2:46 10:G#5:2:44 13:E6:2:46 15:B5:2:42'),
                      (21, '2:E5:2:46 5:C6:2:44 7:A5:2:46 9:E6:2:44 13:C6:2:44')):
        s.line('kantele', bar, line, gain=1.1)
    s.phrase('whistler', 20, SECOND, up=12, gain=.74)
    s.fx('fx-rain', 19, 0, 50, 5)
    s.line('horn', 21, FIRST, up=-12, gain=.8)
    s.line('air', 20, '0:B4+E5:15:52')
    s.line('air', 21, '0:E4+A4+C5:15:60')
    # The storm: threes against the twos.
    s.kit(22, kick='9..8..9..8..9.9.', snare='2223334445566789', hat='53535353........')
    for step, note in ((0, 'B3'), (3, 'D4'), (6, 'F4'), (9, 'G#4'), (12, 'B4')):
        s.note('squall', 22, step, [KEYS(note)-12, KEYS(note)-6, KEYS(note)], 3.4, 82+2*step)
    for step in range(16):
        s.line('timpani', 22, f'{step}:{"B2" if step % 6 < 3 else "F2"}:1:{48+3*step-6*(step % 2)}')
    s.line('run', 22, '0:F5:.9:80 1:G#5:.9:80 2:B5:.9:84 3:G#5:.9:82 4:B5:.9:84 5:D6:.9:88 6:B5:.9:84 7:D6:.9:88 8:F6:.9:92 9:D6:.9:88 10:F6:.9:92 11:G#6:.9:96 12:F6:.9:92 13:D6:.9:90 14:B5:.9:88 15:G#5:.9:92')
    sound('gust', 21, 14, 'storm', 20, 2)
    sound('spark', 22, 12, 'the wire sparks', 5)
    # Everybody loses a shoe, in turn. Then the bass says where one is.
    s.fx('crash', 23, 0, 1, 1)
    s.line('reeds', 23, '0:E4+G#4+B4+D5:1.6:100 3.4:G#4+B4:1:66 6.3:E4:.8:50')
    s.line('pah', 23, '2.6:G#3+B3+D4:.9:74 7.4:G#3+D4:.7:52 14:G#3+B3+D4:1.1:84')
    for step, v in ((0, 9), (1.7, 6), (3.1, 7), (3.8, 4), (5.6, 6), (6.3, 3), (8.2, 4), (12, 4), (14, 7)):
        s.note('tap', 23, step, [], 1, v*11)
    for step, v in ((0, 95), (2.3, 66), (4.7, 74), (7.1, 50)):
        s.note('kick', 23, step, [], 1, v)
    s.line('timpani', 23, '0:E2:2:100 2.2:B2:1:62 4.9:E2:1:50')
    sound('points', 23, 9, 'something small falls over', 62)
    sound('bell', 24, 0, 'bell in the sun', '0:E6:5:78')
    s.line('glock', 24, FIRST.replace('C6', 'C#6').replace('12:A5', '12:B5').replace('11:B5', '11:A5'), up=12, gain=.8)
    s.line('violins', 24, '0:C#5+E5:7.4:70 8:E5+A5:3.6:74 12:D5+G5:3.4:78')


def stations(s, sound):
    """Four: the same tune at half the speed under a high roof. Then four platforms, a bar each."""
    wide = {25: '0:E5:5.8:86 6:D#5:1.9:72 8:E5:3.8:82 12:G5:3.9:88', 26: '0:C6:9.6:100 10:B5:1.9:84 12:A5:3.9:90', 27: '0:A5:5.8:94 6:G5:1.9:82 8:F5:3.8:86 12:C6:3.9:96',
            28: '0:B5:3.9:92 4:A5:3.9:88 8:G5:3.9:86 12:F5:3.9:84', 29: '0:D5:5.8:86 6:C#5:1.9:74 8:D5:3.8:84 12:G5:1.9:94 14:B5:1.8:102'}
    for bar, line in wide.items():
        s.line('violins', bar, line, gain=.92)
        s.line('horn', bar, line, up=-12, gain=.95)
    for bar, line in {25: '0:C3+G3:15.6:80', 26: '0:A2+E3:15.6:80', 27: '0:F2+C3:15.6:82', 28: '0:G2+D3:15:80', 29: '0:G2+D3:13:84'}.items():
        s.line('bows', bar, line)
    for bar, line in {25: '0:G4:7.6:62 8:C5:7.6:64', 26: '0:E4:7.6:66 8:E5:3.7:68 12:C5:3.7:64', 27: '0:F4:7.6:66 8:A4:7.6:66', 28: '0:D5:3.7:66 4:F4:3.7:62 8:E4:3.7:62 12:D4:3.7:62', 29: '0:B4:7.6:66 8:F4:3.6:72'}.items():
        s.line('run', bar, line)
    # Far off, in another hall, the humppa goes on without us.
    for bar, low, chord in ((25, 'C3 G2', 'C'), (26, 'A2 E2', 'Am'), (27, 'F2 C3', 'F'), (28, 'G2 D3', 'G'), (29, 'G2 D3', 'G')):
        for i, step in enumerate((0, 4, 8, 12)):
            s.line('bass', bar, f'{step}:{low.split()[i % 2]}:2.4:{70-6*(i % 2)}')
            s.note('pah', bar, step+2, [KEYS(k) for k in CHORDS[chord].split()], .9, 46-5*(i % 2))
        s.kit(bar, tap='..3...2...3...2.', kick='4.......4.......')
    for bar, notes in {25: 'C5 E5 G5 C6 G5 E5 C5 G4', 26: 'C5 E5 A5 C6 A5 E5 C5 A4', 27: 'C5 F5 A5 C6 A5 F5 C5 A4'}.items():
        for i, name in enumerate(notes.split()):
            s.line('kantele', bar, f'{2*i}:{name}:4:{66-8*(i % 2)}')
    # The escalator: one step a step, all the way down.
    for i, name in enumerate('B5 A5 G5 F5 E5 D5 C5 B4 A4 G4 F4 E4 D4 C4 B3 A3'.split()):
        s.line('kantele', 28, f'{i}:{name}:1.5:{72-i}')
    s.accents.append(('escalator, one tread a sixteenth', 28, 0))
    sound('tunnel', 29, 0, 'a train comes in', 9)
    sound('doors', 29, 8, 'doors', 3.5)
    for step in range(8, 16):
        s.line('timpani', 29, f'{step}:G2:1:{30+6*(step-8)}')
    s.line('run', 29, '12:D5:.9:82 13:E5:.9:86 14:F5:.9:92 15:G5:.9:96')
    for bar in (30, 31, 32):
        s.kit(bar, **GALLOP | dict(snare='3.7.3368337.3379'))
    s.kit(33, kick='9...8.........8.', tap='..8...........8.', snare='3.7.3.........56', hat='63546.........54')
    for bar, line in {30: '0:C3:3:100 4:G2:2:78', 31: '0:F2:3:98 12:C3:2:78', 32: '0:D3:3:98 8:G2:3:94', 33: '0:E2:3:100'}.items():
        s.line('timpani', bar, line)
    for bar, chord, db in ((30, 'G3+C4+E4+G4', 1), (31, 'A3+C4+F4+A4', -3), (32, 'F#3+A3+C4+F#4', -3), (33, 'G#3+B3+D4+E4', -1)):
        s.fx('crash', bar, 0, 1, db)
        s.line('horn', bar, f'0:{chord}:{3.4 if bar < 31 else 1.8}:100')
    sound('bell', 30, 0, 'station hit, bell', '0:C6:5:90')
    sound('contact', 31, 0, 'station hit, contactor', 4)
    sound('metro_joint', 32, 0, 'station hit, deep in the rock', 4)
    sound('ticket', 33, 0, 'station hit, ticket reader', 2)
    s.line('horn', 32, '4:C4:3.7:88 8:D4:3.7:92 12:F4:3.3:96')
    # Exactly where we were.
    s.accents.append(('dead stop: the pah is missing', *STOP[0]))
    s.accents.append(('and here is the pah', *STOP[1]))
    s.kit(34, kick='7...5...4.......', tap='..6...5...3.....', swish='4...3...2...1...')
    s.line('violins', 34, '0:E4:7.4:62 8:C4:7.4:54')


def october(s, sound):
    """Five: one reed and a few strings, in no hurry."""
    for bar, line in {35: '0:E5:5.7:70 6:D#5:1.8:58 8:E5:3.7:66 12:A5:3.8:74', 36: '0:C6:5.7:84 6:B5:1.8:68 8:A5:3.7:74 12:F5:3.7:68'}.items():
        s.line('solo', bar, line)
    s.note('inhale', 36, 14.2, [], 1.6, 50)
    s.phrase('whistler', 37, '0:G5:5.8:70 6:F#5:1.9:58 8:G5:3.8:68 12:C6:3.9:80', up=12)
    s.phrase('whistler', 38, '0:B5:5.6:76 6:A5:1.9:62 8:G#5:5:68', up=12)
    s.line('solo', 38, '12:B4:1.7:58 14:D5:1.8:62')
    for bar, line in {35: '0:A2+E3:15.6:62', 36: '0:D3+A3:7.8:62 8:G2+D3:7.8:60', 37: '0:C3+G3:7.8:62 8:F2+C3:7.8:60', 38: '0:E3+B3:11:60'}.items():
        s.line('bows', bar, line)
    for bar, line in {35: '0:C5:7.6:54 8:B4:3.7:50 12:C5:3.7:54', 36: '0:F4:7.6:56 8:F4:3.7:52 12:B4:3.7:52', 37: '0:E4:5.7:56 6:D4:1.8:48 8:F4:3.7:54 12:A4:3.7:56', 38: '0:D5:5.6:58 6:C5:1.8:50 8:B4:6:52'}.items():
        s.line('run', bar, line)
    for bar, notes in {35: 'A3 E4 A4 C5 . E4 A4 E4', 36: 'D4 F4 A4 D5 G3 D4 F4 B4', 37: 'C4 E4 G4 E4 F3 C4 F4 A4', 38: 'E3 B3 E4 G#4 . . . .'}.items():
        for i, name in enumerate(notes.split()):
            if name != '.':
                s.line('kantele', bar, f'{2*i}:{name}:4:{62-7*(i % 2)}')
        s.kit(bar, swish='3.......2.......')
        s.line('bass', bar, f'0:{dict(zip((35, 36, 37, 38), ("A2", "D3", "C3", "E2")))[bar]}:5:62'+('' if bar > 37 else f' 8:{dict(zip((35, 36, 37), ("E2", "G2", "F2")))[bar]}:5:56'))
    sound('points', 38, 8, 'points, dry', 90)
    sound('bell', 35, 0, 'a bell, soft', '0:A5:6:44')


def winter(s, sound):
    """Six: a music box. It keeps better time than the band, until it runs down."""
    notes = {39: FIRST, 40: SECOND, 41: '0:D5:2:88 3:C#5:1:76 4:D5:2:84 6:F5:2:86 8:A5:2:94 11:G#5:1:78 12:A5:3:86', 42: '0:C6:3:92 3:B5:1:76 4:C6:2:84 6:A5:2:82 8:G5:3:88 11:F5:1:74 12:E5:3:80',
             43: '0:F5:3:80 4:A5:3:74 8:B5:3:78 12:D6:3:72', 44: '0:C6:2:70 2.1:B5:2:66 4.6:A5:2:60 7.6:G#5:2:54 11.3:E5:3:46'}
    for bar, line in notes.items():
        s.line('box', bar, line, up=12)
        if bar < 43:
            s.line('glock', bar, ' '.join(line.split()[::2]), up=12, gain=.55)
            s.kit(bar, shaker='6.3.5.3.6.3.5.3.', kick='5.......4.......', tap='..3...2...3...2.')
    comb = {39: 'A4 E5 C5 E5 A4 E5 C5 E5', 40: 'G#4 D5 B4 D5 G#4 D5 B4 D5', 41: 'A4 F5 D5 F5 A4 F5 D5 F5', 42: 'A4 F5 C5 F5 G4 E5 C5 E5', 43: 'F4 . A4 . B4 . D5 .'}
    for bar, line in comb.items():
        for i, name in enumerate(line.split()):
            if name != '.':
                s.line('box', bar, f'{2*i}:{name}:2:{52-6*(i % 2)}')
    for bar, chord, v in ((39, 'A4+C5+E5', 52), (40, 'G#4+B4+E5', 58), (41, 'F4+A4+D5', 60), (42, 'F4+A4+C5', 62), (43, 'F4+B4+D5', 54)):
        s.line('air', bar, f'0:{chord}:15:{v}')
    s.line('air', 44, '0:E4+G#4+B4:13:42')
    sound('gust', 39, 12, 'the blizzard goes by', 20, 0)
    sound('whoosh', 41, 0, 'the plough throws snow', 5)
    sound('joint', 41, 0, 'tram through snow', '5.4.....4.3.....')
    sound('breaker', 42, 0, 'lights of the low sun', 4, -5)
    # The low sun: one warm line from the horns.
    s.line('horn', 42, '0:F4:3.8:62 4:A4:3.8:68 8:C5:5.8:76 14:B4:1.9:62')
    s.line('horn', 43, '0:A4:7.6:66 8:F4:7:56')
    s.line('horn', 41, '8:D4:7.6:56')

    # Seven. 23:59. It went like this. Or like this.
    for bar in (45, 46, 47):
        for step in (0, 4, 8, 12):
            s.fx('fx-relay', bar, step, 2, 0 if step % 8 == 0 else -5)
    s.accents.append(('the clock relay, every oom-pah', 45, 0))
    s.line('air', 45, '0:E4+B4:44:34')
    s.note('inhale', 45, 2.2, [], 1.6, 44)
    s.phrase('whistler', 45, '4:E5:2.8:46 7:D#5:.9:38 8:E5:1.9:44 10:G5:3.3:42', up=12, gain=1.35)
    s.phrase('whistler', 46, '8:E5:2.8:44 11:D#5:.9:36 12:E5:2.5:42', up=12, gain=1.3)
    s.phrase('whistler', 47, '3:E5:1.5:38 5:D#5:5.5:38', up=12, gain=1.3)
    s.note('inhale', 47, 12.5, [], 3, 74)


def countdown(s, sound):
    """Eight: ten numbers, equally unimpressed."""
    for i, ((top, inner, low), (bar, step)) in enumerate(zip(COUNT, s.hits)):
        v = (66, 72, 79, 82, 86, 95, 97, 103, 107, 114)[i]
        long = 1 if i > 4 else 2
        keys = '+'.join([*inner.split(), top])
        s.line('reeds', bar, f'{step}:{keys}:{2.8*long:.1f}:{v}', up=12)
        s.line('brass', bar, f'{step}:{keys}:{(2.2, 2.5)[i % 2]*long:.1f}:{v}')
        s.line('violins', bar, f'{step}:{top}:{3.5*long:.1f}:{v}', up=12)
        s.line('bell', bar, f'{step}:{top}:{5*long}:{v+8}', up=12)
        s.line('bass tuba-0', bar, f'{step}:{low}:{3*long:.1f}:{v}')
        s.line('timpani', bar, f'{step}:{"C3" if i % 2 == 0 else "G2"}:3:{v}')
        s.note('kick', bar, step, [], 1, v)
        s.note('snare', bar, step, [], 1, v-10)
        if i < 5:
            s.line('pah', bar, f'{step+2}:{keys}:1.1:{v-20} {step+6}:{keys}:.9:{v-27}')
            s.line('bass', bar, f'{step+4}:{low}:2:{v-16}')
            s.note('tap', bar, step+2, [], 1, 54+5*i)
            s.note('tap', bar, step+6, [], 1, 46+5*i)
            for k in range(8-min(i, 4), 8):
                s.line('timpani', bar, f'{step+k}:{"G2" if i % 2 == 0 else "C3"}:.8:{26+5*i+3*(k-4)}')
        else:
            s.line('pah', bar, f'{step+2}:{keys}:1:{v-10-4*(i % 2)}')
            s.note('tap', bar, step+2, [], 1, 84-8*(i % 2))
    for i, (bar, step) in enumerate(s.hits[:5]):  # What a tram does while it waits for its number.
        sound(('doors', 'ticket', 'spark', 'contact', 'breaker')[i], bar, step+4, ('doors', 'ticket reader', 'the wire sparks', 'contactor', 'breaker')[i], 2.5, -4)
    s.fx('fx-riser', 49, 8, 26, 0)


def midnight(s, sound):
    """Nine and ten: everybody, and then the bell."""
    sound('impact', 52, 0, 'midnight', 10, 2)
    sound('spark', 52, 0, 'the wire sparks', 9)
    sound('spark', 56, 0, 'the wire sparks', 8, -1)
    for bar, db in ((52, 2), (53, -5), (54, -1), (55, -2), (56, 2), (57, 0), (58, -1)):
        s.fx('crash', bar, 0, 1, db)
    s.fx('crash', 58, 14, 1, 2)
    for bar in range(52, 58):
        s.kit(bar, **GALLOP)
    s.row('snare', 55, '3.8.337933567899')
    s.row('snare', 57, '3.8.337944567899')
    s.kit(58, kick='9...9...9...9.9.', snare='3.8.338999..9.9.', open='..6...6.........', hat='6354635463......')
    for bar, line in {52: '0:C3:3:104 4:G2:2:82 8:C3:3:95 12:G2:1:84 14:G2:1:78 15:G2:1:84', 53: '0:C3:3:98 8:C3:3:90 14:G2:1:84', 54: '0:G2:3:100 4:G2:1:78 8:G2:3:94 12:G2:1:82 13:G2:1:86 14:G2:1:90 15:G2:1:95',
                      55: '0:C3:3:104 8:C3:3:94 12:Ab2:3:100', 56: '0:G2:3:106 4:C3:1:82 6:C3:1:88 8:G2:3:98 12:C3:1:84 14:G2:1:88', 57: '0:C3:3:104 8:G2:2:98 10:G2:1:84 11:G2:1:86 12:G2:1:90 13:G2:1:93 14:G2:1:97 15:G2:1:102',
                      58: '0:C3:3:108 4:G2:1:86 6:G2:1:92 8:C3:3:104 12:G2:2:97 14:C3:6:112'}.items():
        s.line('timpani', bar, line)
    for bar, line in {52: '0:G4:7.6:96 8:E4:3.8:93 12:G4:3.8:97', 53: '0:F4:3.8:95 4:A4:3.8:98 8:F4:3.8:94 12:D4:3.8:96', 54: '0:B4:7.6:100 8:G4:3.8:97 12:F4:3.8:100', 55: '0:G4:3.8:102 4:Bb4:3.8:104 8:C5:3.8:106 12:C5:3.8:100',
                      56: '0:E4:3.8:100 4:G4:3.8:102 8:C5:5.7:108 14:B4:1.8:98', 57: '0:A4:3.8:104 4:C5:3.8:106 8:D5:3.8:106 12:F4:3.8:100', 58: '0:E4:3.7:104 4:D4:3.7:98 8:E4:3.6:104'}.items():
        s.line('horn', bar, line)
    # The second desk runs up to the next phrase each time the tune rests.
    for bar, line in {53: '8:F4:.9:80 9:G4:.9:76 10:A4:.9:84 11:Bb4:.9:82 12:C5:.9:90 13:D5:.9:90 14:E5:.9:98 15:F5:.9:100', 54: '12:G4:.9:84 13:A4:.9:84 14:B4:.9:94 15:D5:.9:100',
                      56: '8:E4:.9:82 9:F4:.9:80 10:G4:.9:86 11:A4:.9:84 12:B4:.9:92 13:C5:.9:92 14:D5:.9:98 15:E5:.9:102', 58: '8:C5:.9:90 9:D5:.9:88 10:E5:.9:96 11:F5:.9:96 12:G5:1.6:106'}.items():
        s.line('run', bar, line)
    # The driver has remembered, and whistles along on top.
    for bar in (54, 55, 56, 57):
        s.phrase('whistler', bar, TUNE[bar] if bar != 57 else TUNE[bar].replace('0:F6', '0:F5').replace('4:E6', '4:E5').replace('6:D6', '6:D5'), up=12, gain=.95)
    for bar, peal in {52: 'C6 G5 E5 G5', 53: 'A5 C6 F5 A5', 54: 'D6 B5 G5 D6', 55: 'E6 C6 A5 C6', 56: 'G5 C6 E6 C6', 57: 'F6 C6 B5 G5', 58: 'C6 B5 C6'}.items():
        for i, name in enumerate(peal.split()):
            s.line('bell', bar, f'{4*i}:{name}:4:{74-5*(i % 2) if i else 96}')
    s.accents.append(('tram bells, every oom-pah', 52, 0))
    # Pom, pom.
    s.line('reeds', 58, '12:G4+B4+D5+G5:1.3:92')
    for part, keys in (('reeds', 'G4+C5+E5+G5'), ('brass', 'G3+C4+E4+G4'), ('violins', 'E5+G5+C6')):
        s.line(part, 58, f'14:{keys}:2.4:112')
    s.line('horn', 58, '12:G3:1.5:96 14:C4+E4:2.4:106')
    # The same three notes as ever. The bell knows the fourth.
    s.line('air', 59, '0:C4+G4:30:34')
    s.phrase('whistler', 59, '8:E5:2.8:50 11:D#5:.9:42 12:E5:1.9:48 14:G5:3.2:50', up=12, gain=.9)
    sound('far', 60, 8, 'the bell, far away: the last word', '8:C6:22:92')
