from draw import *

H_FONT, B_FONT = 'Jost', 'Bitter'
CREAM, WOOD, INK, SAGE = '#f4efe6', '#d8b787', '#1d2420', '#2d6a4f'
d = Doc(CREAM)

# Scandinavian home-renovation catalogue background: crisp painted plaster wall + pale oak floorboards
d.rect(0, 0, 1200, 1240, d.grad((0, 0), (0, 1240), [(0, '#f8f4ec'), (1, '#ece5d8')]))
d.rect(0, 1240, 1200, 560, d.grad((0, 1240), (0, 1800), [(0, '#d9bb8d'), (1, '#c4a06d')]))
# Subtle oak plank seams on floor
for fy in (1340, 1455, 1580, 1715):
    d.line([(0, fy), (1200, fy)], '#a88454', 2, stroke_opacity='.45')

# Installed white skirting board on the left side of the wall — stopping abruptly halfway with a gap!
d.rect(0, 1146, 480, 94, '#ffffff', stroke='#d2ccc2', stroke_width=2)
d.line([(0, 1166), (480, 1166)], '#e2ddd4', 3)
# Raw unfinished drywall/concrete seam gap on the right side (the missing 2%!)
d.rect(480, 1222, 720, 18, '#9b9182')
d.rect(480, 1148, 720, 74, '#ded7c9', fill_opacity='.55')

# The one unfitted white skirting board leaning diagonally against the wall for the 8th summer!
d.open(transform='rotate(-14 780 940)')
# Cast shadow behind the leaning board
d.rect(752, 468, 78, 860, '#6e6352', 3, fill_opacity='.22', filter=d.blur(12))
# Primed white wooden trim board with beveled top edge
d.rect(738, 456, 76, 856, d.grad((738, 0), (814, 0), [(0, '#ffffff'), (.75, '#f2efe9'), (1, '#d9d3c8')]), 2)
d.rect(738, 456, 16, 856, '#e7e2d9')
d.rect(738, 456, 76, 856, None, 2, stroke='#c7c0b4', stroke_width=2.5)
d.close()

# Old glass jam jar sitting cleanly on the oak floor beside the gap, holding loose grey finishing nails!
jx, jy = 310, 1124
# Shadow under jar
d.ell(jx, jy + 172, 76, 16, '#6e5637', fill_opacity='.32', filter=d.blur(6))
# Nails visible inside glass jar
for nx, nrot in ((-24, -14), (-12, 8), (0, -6), (14, 15), (26, -10), (-6, 20)):
    d.line([(jx + nx, jy + 150), (jx + nx + nrot * .6, jy + 62)], '#5e666e', 5)
    d.line([(jx + nx + nrot * .6 - 6, jy + 62), (jx + nx + nrot * .6 + 6, jy + 62)], '#454c54', 4)
# Translucent glass jar body
d.rect(jx - 56, jy + 44, 112, 126, '#e8f1f2', 18, fill_opacity='.45', stroke='#8da1a6', stroke_width=4)
d.rect(jx - 44, jy + 62, 14, 92, '#ffffff', 6, fill_opacity='.55')
# Threaded jar neck + brass screw lid resting beside it? Keep open so nails poke slightly out!
d.rect(jx - 44, jy + 26, 88, 22, '#dce7e8', 4, fill_opacity='.55', stroke='#8da1a6', stroke_width=3)
# Faded handwritten kitchen label on jar: "NAULAT"
d.rect(jx - 44, jy + 92, 88, 38, '#f8f2de', 3, stroke='#c7bda4', stroke_width=1.5)
d.text('NAULAT', jx, jy + 119, B_FONT, 17, '#4f4638', 'c', track=.06, wght=600)

# Sage-green carpentry stamp: 2 % JÄLJELLÄ
d.open(transform='rotate(8 308 820)')
d.rect(116, 756, 384, 122, '#f8f4ec', 10, fill_opacity='.92', stroke=SAGE, stroke_width=8)
d.text('2 % JÄLJELLÄ', 308, 839, H_FONT, 52, SAGE, 'c', track=.04, wght=700)
d.close()

# Headline at top (clean Scandinavian geometric sans)
d.lines(['98 % valmis', 'jo kahdeksatta kesää.'], 76, 214, H_FONT, 108, 122, INK, track=-.025, wght=700)
d.text('Kesämökki- ja eteiskunnostus.', 78, 412, B_FONT, 42, '#5a635e', track=-.01, wght=500)

# Bottom wooden-floor brand & small print card (clean white catalogue slip)
d.rect(68, 1344, 1064, 384, '#faf6ee', 14, stroke='#b89563', stroke_width=3)
d.text('Viimeinen Lista', 110, 1446, H_FONT, 72, SAGE, track=-.02, wght=700)
d.lines([
    'Jätämme yhden jalkalistan tarkoituksella asentamatta,',
    'jotta tulevillekin lomille jää puuhaa.',
    'Naulat ovat yhä siinä samassa hillopurkissa.',
], 110, 1528, B_FONT, 34, 52, INK, track=-.01, wght=500)

d.save('viimeinenlista')
