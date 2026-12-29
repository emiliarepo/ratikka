from draw import *

F, M = 'Sora', 'PlexMono'
d = Doc('#07080b')
# Faint 3 a.m. bedroom wall gradient + warm-red LED spill from the clock
d.rect(0, 0, 1200, 1800, d.grad((600, 820), None, [(0, '#1c1318'), (.55, '#0b0c11'), (1, '#050608')], 1080))
# Nightstand surface
d.rect(0, 1140, 1200, 660, d.grad((0, 1140), (0, 1800), [(0, '#171316'), (.35, '#0c0b0e'), (1, '#060608')]))
d.rect(0, 1138, 1200, 4, '#2d2428')
# Red reflection pool cast onto the dark nightstand
d.ell(600, 1188, 460, 64, '#d82018', fill_opacity='.26', filter=d.blur(34))
d.ell(600, 1152, 310, 22, '#ff3528', fill_opacity='.32', filter=d.blur(14))

# Top snooze bar (slightly raised physical button)
d.rect(340, 614, 520, 36, d.grad((340, 614), (340, 650), [(0, '#3e414b'), (1, '#1d1f26')]), 12)
d.text('TORKKU', 600, 639, F, 18, '#818796', 'c', track=.24, wght=600)

# Clock outer casing + shadow
d.rect(108, 660, 984, 496, '#000000', 46, fill_opacity='.72', filter=d.blur(24))
d.rect(112, 644, 976, 492, d.grad((112, 644), (112, 1136), [(0, '#313540'), (.12, '#20222a'), (.9, '#14161b'), (1, '#0d0e12')]), 44)
d.rect(122, 654, 956, 472, None, 38, stroke='#454a58', stroke_width=2, stroke_opacity='.55')

# Recessed smoked-acrylic LED face
d.rect(164, 704, 872, 372, '#080607', 24)
d.rect(164, 704, 872, 372, None, 24, stroke='#262933', stroke_width=3)
# Subtle diagonal glass sheen
k = d.clip('<rect x="164" y="704" width="872" height="372" rx="24"/>')
d.open(clip_path=k)
d.poly([(164, 704), (620, 704), (440, 1076), (164, 1076)], '#ffffff', fill_opacity='.035')
d.close()

SEGS = {
    '0': 'abcedf', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc',
    '5': 'afgcd', '6': 'afgcde', '7': 'abc', '8': 'abcdefg', '9': 'abcfgd',
}

def digit(x, y, ch, col, op='1', filt=None, inset=0):
    w, h, t, g = 148, 250, 26 - inset * 2, 7 + inset
    ht = t / 2
    my = y + h / 2
    polys = {
        'a': [(x+g+ht, y+inset), (x+w-g-ht, y+inset), (x+w-g, y+inset+ht), (x+w-g-ht, y+inset+t), (x+g+ht, y+inset+t), (x+g, y+inset+ht)],
        'b': [(x+w-inset-t, y+g+ht), (x+w-inset-ht, y+g), (x+w-inset, y+g+ht), (x+w-inset, my-g-ht), (x+w-inset-ht, my-g), (x+w-inset-t, my-g-ht)],
        'c': [(x+w-inset-t, my+g+ht), (x+w-inset-ht, my+g), (x+w-inset, my+g+ht), (x+w-inset, y+h-g-ht), (x+w-inset-ht, y+h-g), (x+w-inset-t, y+h-g-ht)],
        'd': [(x+g+ht, y+h-inset-t), (x+w-g-ht, y+h-inset-t), (x+w-g, y+h-inset-ht), (x+w-g-ht, y+h-inset), (x+g+ht, y+h-inset), (x+g, y+h-inset-ht)],
        'e': [(x+inset, my+g+ht), (x+inset+ht, my+g), (x+inset+t, my+g+ht), (x+inset+t, y+h-g-ht), (x+inset+ht, y+h-g), (x+inset, y+h-g-ht)],
        'f': [(x+inset, y+g+ht), (x+inset+ht, y+g), (x+inset+t, y+g+ht), (x+inset+t, my-g-ht), (x+inset+ht, my-g), (x+inset, my-g-ht)],
        'g': [(x+g+ht, my-ht), (x+w-g-ht, my-ht), (x+w-g, my), (x+w-g-ht, my+ht), (x+g+ht, my+ht), (x+g, my)],
    }
    kw = {'fill_opacity': op}
    if filt:
        kw['filter'] = filt
    for s in SEGS[ch]:
        d.poly(polys[s], col, **kw)

xs = [212, 392, 658, 838]
for x in xs:
    digit(x, 764, '8', '#2c1416', '.55')
glow = d.blur(18)
for x, ch in zip(xs, '0656'):
    digit(x, 764, ch, '#ff2418', '.75', glow)
for cy in (840, 944):
    d.circ(600, cy, 18, '#ff2418', fill_opacity='.75', filter=glow)
for x, ch in zip(xs, '0656'):
    digit(x, 764, ch, '#ff3326')
    digit(x, 764, ch, '#ff8d7a', '.45', inset=6)
for cy in (840, 944):
    d.circ(600, cy, 14, '#ff3b2e')
    d.circ(600, cy, 6, '#ffa799')

# Tiny silkscreened alarm status line inside bezel
d.circ(224, 736, 7, '#ff3326')
d.text('HERÄTYS 07:00', 246, 745, M, 24, '#ad524c', track=.06)
d.text('-00:04', 986, 745, M, 24, '#7a403d', 'r', track=.04)

# Rubber feet under the clock
d.rect(200, 1134, 108, 12, '#0a0b0e', 4)
d.rect(892, 1134, 108, 12, '#0a0b0e', 4)

# Headline at top
d.lines(['Herää juuri', 'liian aikaisin.'], 76, 250, F, 146, 156, '#f4f2ec', track=-.045, wght=800)
d.text('Neljä minuuttia ennen herätystä.', 80, 498, F, 48, '#ff5949', track=-.02, wght=500)

# Bottom brand & small print (symmetric margins x=78..1122)
d.circ(94, 1344, 15, '#ff3326')
d.text('Ennakkoherätys', 132, 1368, F, 76, '#ffffff', track=-.035, wght=700)
d.lines([
    'Soi tasan neljä minuuttia ennen oikeaa herätystä.',
    'Ei riitä nukahtamiseen eikä nousemiseen.',
    'Torkkupainike kysyy, oletko varma tästä päivästä.',
], 78, 1478, F, 38, 58, '#adb2bf', track=-.01, wght=400)

d.save('ennakkoheratys')
