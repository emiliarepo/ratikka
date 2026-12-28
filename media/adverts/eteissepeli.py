from draw import *

H_FONT, B_FONT = 'BigShoulders', 'SpaceGrotesk'
KRAFT, INK = '#c8a477', '#181512'
d = Doc(KRAFT)

# Kraft-paper grit sack texture & warm edge vignette
d.rect(0, 0, 1200, 1800, d.grad((600, 780), None, [(0, '#d8b78c'), (.7, '#c6a071'), (1, '#ae8758')], 1100))
# Heavy industrial paper-bag stitched top & bottom seams
for y in (52, 1748):
    d.line([(40, y), (1160, y)], '#8b683f', 3)
    for x in range(56, 1152, 28):
        d.line([(x, y - 9), (x + 12, y + 9)], '#4c3822', 4)

# Top hardware-sack technical rule box
d.rect(68, 92, 1064, 94, None, stroke=INK, stroke_width=5)
d.poly([(96, 144), (114, 114), (144, 120), (154, 152), (124, 166), (98, 158)], INK)
d.text('ETEISSEPELI', 178, 164, H_FONT, 72, INK, track=.04, opsz=72, wght=900)
d.text('RAEKOKO 3–6 MM  ·  100 % GRANIITTI', 1104, 150, B_FONT, 26, INK, 'r', track=.04, wght=700)

# Bold industrial stencil headline (fits cleanly inside x=68..1132 with clear inter-line air)
d.lines(['KEVÄÄN NARINAA', 'YMPÄRI VUODEN.'], 68, 378, H_FONT, 158, 178, INK, track=-.005, opsz=72, wght=900)

# Dark charcoal entry-mat display tray showcasing 7 granite chips like cut gemstones
mx, my, mw, mh = 68, 646, 1064, 662
d.rect(mx, my, mw, mh, '#232220', 10)
for ry in range(my + 26, my + mh - 14, 24):
    d.rect(mx + 18, ry, mw - 36, 7, '#191816', 2)
d.rect(mx, my, mw, mh, None, 10, stroke=INK, stroke_width=6)

def stone(cx, cy, s, rot, base, hi, lo):
    pts = [(-1.0, -0.32), (-0.42, -0.92), (0.58, -0.78), (1.02, -0.06), (0.64, 0.84), (-0.48, 0.9), (-0.96, 0.34)]
    c, sn = math.cos(rot), math.sin(rot)
    tr = lambda x, y: (cx + (x * c - y * sn) * s, cy + (x * sn + y * c) * s)
    outer = [tr(x, y) for x, y in pts]
    mid = tr(0.06, -0.06)
    d.poly([(x + 12, y + 16) for x, y in outer], '#0d0c0b', fill_opacity='.65', filter=d.blur(6))
    d.poly([outer[0], outer[1], outer[2], mid], hi)
    d.poly([outer[2], outer[3], outer[4], mid], base)
    d.poly([outer[4], outer[5], outer[6], mid], lo)
    d.poly([outer[6], outer[0], mid], mix(base, hi, .4))
    d.line([outer[0], outer[1], outer[2]], mix(hi, '#ffffff', .35), 3)

stone(600, 956, 126, 0.18, '#8b8e91', '#b9bcc0', '#585b5e')
stone(352, 862, 86, -0.45, '#a88982', '#d1b5ae', '#705853')
stone(846, 852, 92, 0.62, '#7d8287', '#aeb4ba', '#4e5358')
stone(236, 1080, 74, 0.35, '#8c8f92', '#bbc0c4', '#585c60')
stone(446, 1130, 72, -0.72, '#777b80', '#a6abb0', '#494c50')
stone(784, 1112, 82, -0.22, '#a3857e', '#ccafa8', '#6b544e')
stone(974, 1062, 68, 0.95, '#868b90', '#b6bcc2', '#52565a')

# Specimen caption strip (generous width so text sits cleanly inside)
d.rect(mx + 24, my + mh - 58, 424, 38, '#141311', 4)
d.text('AITO HIEKOITUSMURSKE · HELSINKI', mx + 42, my + mh - 32, B_FONT, 19, '#d8c3a5', track=.06, wght=600)

# Bottom kraft-sack specification block
d.lines([
    'Kaksi kourallista aitoa mursketta suoraan eteisen matolle',
    'joka kuukausi. Terävin kivi löytää sukan myös pimeässä.',
], 68, 1412, B_FONT, 35, 52, INK, track=-.02, wght=600)
d.rect(68, 1528, 1064, 4, INK)
d.text('Kesäerä sisältää kolme kuivaa koivunlehteä kaupan päälle.', 68, 1592, B_FONT, 34, '#362b1f', track=-.015, wght=500)
d.text('TOIMITUS POSTILUUKUSTA  ·  EI PALAUTUSOIKEUTTA', 68, 1682, B_FONT, 26, '#4b3b29', track=.08, wght=700)

d.save('eteissepeli')
