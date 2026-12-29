from draw import *

F = 'Schibsted'
NAVY, INK, BLUE, RED = '#102948', '#102238', '#175ca8', '#c83428'
d = Doc('#f6f8fa')

# Top broadcast masthead bar
d.rect(0, 0, 1200, 148, NAVY)
# Brand mark: a weather sun/clock with a counter-clockwise arrow
d.circ(102, 74, 34, None, stroke='#6bc2e8', stroke_width=7)
d.path('M102 40A34 34 0 1 0 134 62', None, stroke='#f7c631', stroke_width=7, stroke_linecap='round')
d.poly([(114, 24), (92, 42), (118, 52)], '#f7c631')
d.circ(102, 74, 8, '#ffffff')
d.text('Eilissää', 162, 95, F, 62, '#ffffff', track=-.025, wght=800)
d.rect(860, 44, 272, 60, '#1d4473', 8)
d.text('EILINEN · 100 %', 996, 86, F, 29, '#bfe6f7', 'c', track=.05, wght=700)

# Headline
d.lines(['100 % varma', 'ennuste.'], 68, 322, F, 148, 144, INK, track=-.045, wght=800)
d.text('Eilisestä.', 68, 612, F, 148, BLUE, track=-.045, wght=800)

# Broadcast map card (Uusimaa / Gulf of Finland weather map)
mx, my, mw, mh = 68, 676, 1064, 718
d.rect(mx, my, mw, mh, '#b7def0', 18)
k = d.clip(f'<rect x="{mx}" y="{my}" width="{mw}" height="{mh}" rx="18"/>')
d.open(clip_path=k)
for gx in range(mx + 140, mx + mw, 160):
    d.path(f'M{gx} {my}V{my+mh}', None, stroke='#9acbe3', stroke_width=2)
for gy in range(my + 120, my + mh, 140):
    d.path(f'M{mx} {gy}H{mx+mw}', None, stroke='#9acbe3', stroke_width=2)
# Stylized southern Finland / Uusimaa coastline
coast = (
    f'M{mx} {my}H{mx+mw}V{my+390}'
    f'C{mx+960} {my+370} {mx+890} {my+440} {mx+800} {my+428}'
    f'C{mx+720} {my+418} {mx+690} {my+472} {mx+610} {my+490}'
    f'C{mx+555} {my+505} {mx+525} {my+462} {mx+470} {my+478}'
    f'C{mx+400} {my+498} {mx+350} {my+542} {mx+250} {my+535}'
    f'C{mx+160} {my+528} {mx+100} {my+572} {mx} {my+556}Z'
)
d.path(coast, '#8fbd89', stroke='#6c9c67', stroke_width=3)
d.path(
    f'M{mx} {my}H{mx+mw}V{my+260}'
    f'C{mx+860} {my+290} {mx+640} {my+250} {mx+440} {my+330}'
    f'C{mx+270} {my+390} {mx+120} {my+360} {mx} {my+385}Z',
    '#a3cb9c'
)
# Offshore islands (placed clear of raindrops)
d.ell(mx + 462, my + 566, 36, 14, '#8fbd89', stroke='#6c9c67', stroke_width=2)
d.ell(mx + 568, my + 564, 28, 12, '#8fbd89', stroke='#6c9c67', stroke_width=2)
d.ell(mx + 224, my + 584, 38, 13, '#8fbd89', stroke='#6c9c67', stroke_width=2)

# Weather icon: optimistic sun peeking behind a stubborn raincloud
d.circ(mx + 436, my + 236, 86, '#f6c328')
for a in range(12):
    ang = a * math.pi / 6
    x1, y1 = mx + 436 + 104 * math.cos(ang), my + 236 + 104 * math.sin(ang)
    x2, y2 = mx + 436 + 130 * math.cos(ang), my + 236 + 130 * math.sin(ang)
    d.line([(x1, y1), (x2, y2)], '#f6c328', 12)
d.path(
    f'M{mx+238} {my+368}H{mx+532}a66 66 0 0 0 4 -132a92 92 0 0 0 -174 -24a78 78 0 0 0 -132 42a58 58 0 0 0 8 114Z',
    d.grad((mx + 230, my + 186), (mx + 560, my + 376), [(0, '#ffffff'), (.6, '#dce4ec'), (1, '#aebac7')])
)
for rx in (mx + 286, mx + 356, mx + 426, mx + 496):
    d.line([(rx, my + 398), (rx - 17, my + 446)], '#2570b8', 11)
    d.line([(rx - 25, my + 474), (rx - 38, my + 512)], '#2570b8', 11)

# Big temperature badge
d.rect(mx + 656, my + 154, 324, 212, '#ffffff', 20, fill_opacity='.94')
d.text('+3°', mx + 818, my + 300, F, 142, INK, 'c', track=-.05, wght=800)
d.text('TUNTUI KUIN -1°', mx + 818, my + 344, F, 25, '#52657a', 'c', track=.04, wght=700)

# Bold crimson rubber stamp: OLI JO
d.open(transform=f'rotate(-9 {mx+826} {my+512})')
d.rect(mx + 640, my + 442, 372, 134, '#ffffff', 12, fill_opacity='.9', stroke=RED, stroke_width=10)
d.text('OLI JO', mx + 826, my + 538, F, 88, RED, 'c', track=.06, wght=900)
d.close()

# Broadcast lower-third chyron bar (cleanly spaced, zero overlap)
d.rect(mx, my + mh - 86, mw, 86, NAVY)
d.text('HELSINKI +3°  ·  ESPOO +3°  ·  VANTAA +2°', mx + 34, my + mh - 32, F, 27, '#ffffff', track=.02, wght=700)
d.text('TOTEUTUMA 100 %', mx + mw - 34, my + mh - 32, F, 27, '#f7c631', 'r', track=.03, wght=800)
d.close()
d.rect(mx, my, mw, mh, None, 18, stroke='#102948', stroke_width=4)

# Footer copy (wrapped cleanly inside x=68..1132)
d.lines([
    'Eilen satoi hieman enemmän kuin luultiin.',
    'Muistutamme sateenvarjosta aina seuraavana aamuna',
    'klo 08.15.',
], 68, 1484, F, 38, 54, INK, track=-.015, wght=600)
d.text('Eilissää — Jälkikäteen oikeassa jo vuodesta 2014.', 68, 1702, F, 35, '#50647a', track=-.01, wght=500)

d.save('eilissaa')
