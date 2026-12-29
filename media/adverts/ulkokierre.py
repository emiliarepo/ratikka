from draw import *

H_FONT, B_FONT = 'Caprasimo', 'Figtree'
BAG, BROWN, CRUST, INK = '#f5e8d0', '#5a2d14', '#b8682c', '#3b1c0b'
d = Doc(BAG)

# Warm bakery paper-bag ground with subtle vertical kraft ribs
d.rect(0, 0, 1200, 1800, d.grad((600, 780), None, [(0, '#faf0dc'), (.7, '#f2e1c3'), (1, '#e4cea8')], 1150))
for rx in range(24, 1200, 36):
    d.rect(rx, 0, 2, 1800, '#dec59c', fill_opacity='.28')

# Bakery header badge (classic Finnish konditoria stamp feel)
d.line([(76, 126), (1124, 126)], BROWN, 4)
d.text('LEIPOMO ULKOKIERRE  ·  HELSINKI', 600, 102, B_FONT, 28, '#7a4424', 'c', track=.18, wght=700)

# Bold warm display headline
d.lines(['Pelkkä korvapuustin', 'reuna.'], 600, 274, H_FONT, 96, 108, INK, anchor='c', track=-.02)

# Overhead lino-cut / woodblock-style cinnamon bun with a spotless circular hole where the soft middle used to be!
cx, cy = 600, 888
# Soft bakery-paper shadow under the outer ring
d.circ(cx + 12, cy + 20, 348, '#6e4522', fill_opacity='.22', filter=d.blur(20))

# Outer flaky bun ring (slightly organic scalloped silhouette)
d.circ(cx, cy, 342, d.grad((cx - 220, cy - 220), (cx + 220, cy + 220), [(0, '#d98a42'), (.55, '#b66325'), (1, '#7c3c13')]))
# Concentric baked cinnamon-sugar swirl layers inside the outer ring
d.circ(cx, cy, 294, None, stroke='#522209', stroke_width=24)
d.circ(cx, cy, 246, None, stroke='#e39c55', stroke_width=18)
d.circ(cx, cy, 212, None, stroke='#61290c', stroke_width=22)

# Scattered crisp white pearl-sugar crystals (raesokeri!) around the outer ring
for deg, rad, sz in (
    (12, 272, 12), (48, 258, 10), (82, 286, 13), (118, 264, 11), (156, 280, 12),
    (194, 260, 10), (232, 284, 13), (268, 266, 11), (308, 282, 12), (344, 254, 10),
    (30, 310, 9), (138, 306, 9), (250, 312, 10), (326, 308, 9),
):
    a = math.radians(deg)
    sx, sy = cx + rad * math.cos(a), cy + rad * math.sin(a)
    d.rect(sx - sz / 2, sy - sz / 2, sz, sz * .85, '#fffdf7', 3, transform=f'rotate({deg*1.7:.0f} {sx:.0f} {sy:.0f})')

# The spotless, empty circular hole in the exact centre (showing the bakery paper right through!)
d.circ(cx, cy, 166, '#7a451c')  # crisp inner baked cut wall
d.circ(cx, cy, 154, BAG)        # clean empty paper showing through!
# Three tiny honest crumbs placed well clear of the centre text
d.circ(cx - 56, cy - 68, 5, '#8c4a1d')
d.circ(cx + 66, cy + 68, 4.5, '#a65c29')
d.circ(cx - 26, cy + 88, 3.5, '#8c4a1d')
# Faint dashed circle & tiny bakery QA note inside the empty hole
d.circ(cx, cy, 134, None, stroke='#b89970', stroke_width=2.5, stroke_dasharray='8 8')
d.text('SYÖTY', cx, cy - 6, B_FONT, 30, '#8a6642', 'c', track=.16, wght=700)
d.text('LAADUNVALVONNASSA', cx, cy + 28, B_FONT, 17, '#9e7c58', 'c', track=.08, wght=600)

# Bottom brand & small print
d.text('Ulkokierre', 600, 1390, H_FONT, 86, BROWN, 'c', track=-.02)
d.lines([
    'Leipomo rehellisille ihmisille. Pehmeä keskusta syötiin',
    'jo leipomossa. Kuiva, rehellinen ja helppo murustaa',
    'näppäimistölle tai asemapenkin väliin.',
], 600, 1482, B_FONT, 36, 54, INK, anchor='c', track=-.01, wght=500)
d.line([(76, 1692), (1124, 1692)], BROWN, 3)
d.text('Ei sisällä pehmeää osaa  ·  Paistettu aamulla', 600, 1742, B_FONT, 27, '#7a4424', 'c', track=.08, wght=600)

d.save('ulkokierre')
