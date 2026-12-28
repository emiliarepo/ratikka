from draw import *

H_FONT, B_FONT = 'Lora', 'Outfit'
WOOD, CREAM, BRASS, RED = '#28170f', '#f4ead7', '#d8ae58', '#c82d20'
d = Doc(WOOD)

# Smoked-alder horizontal sauna wall planks
d.rect(0, 0, 1200, 1800, d.grad((600, 820), None, [(0, '#442819'), (.58, '#2b1910'), (1, '#180d08')], 1080))
for py in range(180, 1800, 180):
    d.rect(0, py, 1200, 8, '#140b06', fill_opacity='.75')
    d.rect(0, py + 8, 1200, 3, '#5d3a26', fill_opacity='.3')

# Headline at top (generous side margins)
d.lines(['Aina sata astetta.', 'Myös kuudessakympissä.'], 600, 208, H_FONT, 90, 108, CREAM, anchor='c', track=-.025, wght=700)

# Giant round Finnish birch-and-brass sauna thermometer
cx, cy = 600, 900
d.circ(cx + 16, cy + 28, 412, '#0b0503', fill_opacity='.62', filter=d.blur(26))
d.circ(cx, cy, 404, d.grad((cx - 280, cy - 280), (cx + 280, cy + 280), [(0, '#e8cda0'), (.45, '#cfa66c'), (1, '#8c6334')]))
d.circ(cx, cy, 404, None, stroke='#5c3e1d', stroke_width=6)
d.circ(cx, cy, 344, d.grad((cx - 240, cy - 240), (cx + 240, cy + 240), [(0, '#f3db94'), (.5, '#c7993c'), (1, '#7a5718')]))
d.circ(cx, cy, 320, d.grad((cx - 120, cy - 160), (cx + 200, cy + 240), [(0, '#fcf8ee'), (.75, '#efe4cc'), (1, '#dac8a4')]))
d.circ(cx, cy, 320, None, stroke='#8f7854', stroke_width=4)

# Radial ticks: 135 deg (bottom-left) clockwise to 405 deg (bottom-right)
angles_deg = [135, 168.75, 202.5, 236.25, 270, 303.75, 337.5, 371.25, 405]
for i in range(41):
    ang = math.radians(135 + i * (270 / 40))
    r1 = 296
    r2 = 268 if i % 5 == 0 else 282
    w = 6 if i % 5 == 0 else 3
    d.line([(cx + r1 * math.cos(ang), cy + r1 * math.sin(ang)), (cx + r2 * math.cos(ang), cy + r2 * math.sin(ang))], '#2a1d14', w)

# Every tick reads 100° except one tiny 99° at bottom-left; hot-zone 100° at 303.75° in red
for i, deg in enumerate(angles_deg):
    ang = math.radians(deg)
    rx = cx + 220 * math.cos(ang)
    ry = cy + 220 * math.sin(ang) + 14
    label = '99°' if i == 0 else '100°'
    sz = 34 if i == 0 else (44 if i == 5 else 37)
    col = '#7a6650' if i == 0 else (RED if i == 5 else '#261910')
    d.text(label, rx, ry, B_FONT, sz, col, 'c', track=-.03, wght=800 if i == 5 else 700)

d.text('°C', cx, cy + 168, H_FONT, 54, '#5a432c', 'c', wght=700)
d.text('KALIBROITU', cx, cy + 214, B_FONT, 22, '#8b7355', 'c', track=.18, wght=600)

# Red pointer needle glued to 303.75° (classic hot side, stopping cleanly just inside the text ring so zero overlap!)
d.open(transform=f'rotate(33.75 {cx} {cy})')
d.poly([(cx - 10, cy + 56), (cx + 10, cy + 56), (cx + 4, cy - 174), (cx, cy - 190), (cx - 4, cy - 174)], '#140c08', fill_opacity='.28', transform='translate(8 8)')
d.poly([(cx - 11, cy + 56), (cx + 11, cy + 56), (cx + 5, cy - 174), (cx, cy - 192), (cx - 5, cy - 174)], RED)
d.close()
# Brass centre cap
d.circ(cx, cy, 28, d.grad((cx - 16, cy - 16), (cx + 16, cy + 16), [(0, '#f5df9c'), (1, '#8c641c')]), stroke='#593d0e', stroke_width=3)
d.circ(cx, cy, 10, '#6b4b14')

# Bottom brand & small print
d.text('Lämpöarvio', 600, 1454, H_FONT, 86, BRASS, 'c', track=-.015, wght=700)
d.lines([
    'Luotettava puusaunamittari. Viisari on liimattu tehtaalla',
    'ylälauteelle sopivaan lukemaan.',
    'Kestää vieraiden epäilykset, avoimen oven ja märät polttopuut.',
], 600, 1548, B_FONT, 35, 52, '#dfd2bd', anchor='c', track=-.005, wght=400)

d.save('lampoarvio')
