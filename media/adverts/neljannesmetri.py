from draw import *

H_FONT, B_FONT, M_FONT = 'SpaceGrotesk', 'PublicSans', 'PlexMono'
BLUE, GRID, WHITE, YELLOW = '#144170', '#23598f', '#f4f8fc', '#f5cb3c'
d = Doc(BLUE)

# Architectural cyan-blueprint background with subtle vignette & technical millimeter grid
d.rect(0, 0, 1200, 1800, d.grad((600, 800), None, [(0, '#1b4f85'), (1, '#0f3359')], 1150))
for gx in range(40, 1200, 40):
    major = gx % 200 == 0
    d.path(f'M{gx} 0V1800', None, stroke='#5b95cc', stroke_width=2 if major else 1, stroke_opacity='.28' if major else '.12')
for gy in range(40, 1800, 40):
    major = gy % 200 == 0
    d.path(f'M0 {gy}H1200', None, stroke='#5b95cc', stroke_width=2 if major else 1, stroke_opacity='.28' if major else '.12')

# Outer architectural drawing border + title block box
d.rect(44, 44, 1112, 1712, None, stroke=WHITE, stroke_width=4, stroke_opacity='.85')
d.rect(54, 54, 1092, 1692, None, stroke=WHITE, stroke_width=1.5, stroke_opacity='.45')

# Top specification line
d.text('PIIRUSTUS 04-B  ·  OLOHUONE', 82, 106, M_FONT, 24, '#a6c8e8', track=.06)
d.text('MITTAKAAVA 1:20', 1118, 106, M_FONT, 24, '#a6c8e8', 'r', track=.06)
d.line([(54, 130), (1146, 130)], WHITE, 2, stroke_opacity='.5')

# Bold crisp architectural headline
d.lines(['Sohva oli', 'parempi eilen.'], 82, 304, H_FONT, 134, 136, WHITE, track=-.045, wght=700)

# Floor-plan diagram: living-room corner walls + top-down sofa shifted 25 cm left
# Room walls (thick architectural double-line walls)
d.rect(112, 560, 976, 26, WHITE, fill_opacity='.22', stroke=WHITE, stroke_width=3)
d.rect(112, 560, 26, 560, WHITE, fill_opacity='.22', stroke=WHITE, stroke_width=3)
# Window break symbol in top wall
d.rect(360, 558, 380, 30, BLUE, stroke=WHITE, stroke_width=3)
d.line([(360, 573), (740, 573)], WHITE, 2)

# Previous sofa position (dashed ghost outline + yellow masking-tape corner marks!)
px, py, sw, sh = 468, 690, 492, 232
d.rect(px, py, sw, sh, None, 10, stroke='#9bc4e8', stroke_width=4, stroke_dasharray='16 12')
# Masking-tape crosses at the old front corners
for cx, cy in ((px, py + sh), (px + sw, py + sh)):
    d.line([(cx - 18, cy), (cx + 18, cy)], YELLOW, 6)
    d.line([(cx, cy - 18), (cx, cy + 18)], YELLOW, 6)
d.text('EILEN', px + sw - 18, py + 44, M_FONT, 24, '#9bc4e8', 'r', track=.08)

# New sofa position (shifted 25 cm = 148 px to the left!)
nx = px - 148
d.rect(nx, py, sw, sh, '#1e5a94', 12, stroke=WHITE, stroke_width=5)
# Armrests & 3 seat cushions + back cushion (architectural top-down sofa)
d.rect(nx + 10, py + 10, 62, sh - 20, None, 6, stroke=WHITE, stroke_width=3)
d.rect(nx + sw - 72, py + 10, 62, sh - 20, None, 6, stroke=WHITE, stroke_width=3)
d.rect(nx + 72, py + 10, sw - 144, 58, None, 6, stroke=WHITE, stroke_width=3)
for i in range(3):
    cw = (sw - 144) / 3
    d.rect(nx + 72 + i * cw, py + 68, cw, sh - 78, None, 4, stroke=WHITE, stroke_width=2.5)
d.text('TÄNÄÄN', nx + 72 + (sw - 144) / 6, py + sh - 24, M_FONT, 22, WHITE, 'c', track=.06)

# Bold yellow 25 cm dimension callout arrow below the shift
dy = 1018
d.line([(nx, py + sh + 16), (nx, dy + 28)], YELLOW, 3, stroke_dasharray='6 6')
d.line([(px, py + sh + 16), (px, dy + 28)], YELLOW, 3, stroke_dasharray='6 6')
d.line([(nx + 8, dy), (px - 8, dy)], YELLOW, 6)
d.poly([(nx + 2, dy), (nx + 28, dy - 14), (nx + 28, dy + 14)], YELLOW)
d.text('25 cm', (nx + px) / 2, dy - 22, M_FONT, 42, YELLOW, 'c', track=.02)
d.text('(VASEMMALLE)', (nx + px) / 2, dy + 44, M_FONT, 22, '#f7df8d', 'c', track=.08)

# Small architectural rug & coffee table for scale
d.rect(368, 1084, 340, 128, None, 6, stroke='#7cb0de', stroke_width=2.5)
d.text('PÖYTÄ', 538, 1156, M_FONT, 22, '#7cb0de', 'c', track=.12)

# Bottom architectural title block
d.line([(54, 1300), (1146, 1300)], WHITE, 3)
d.line([(760, 1300), (760, 1746)], WHITE, 2, stroke_opacity='.55')

d.text('Neljännesmetri', 82, 1394, H_FONT, 68, WHITE, track=-.035, wght=700)
d.lines([
    'Siirrämme kalusteet 25 senttiä vasemmalle',
    'ja palaamme ensi tiistaina kuuntelemaan,',
    'miltä se tuntuu.',
], 82, 1482, B_FONT, 32, 48, '#d4e6f7', track=-.01, wght=400)
d.text('Vanha paikka merkitään maalarinteipillä paluuta varten.', 82, 1692, B_FONT, 25, '#9ec3e6', wght=500)

# Right title-block stamp
d.text('SISÄSIIRTOPALVELU', 788, 1368, M_FONT, 22, '#a6c8e8', track=.06)
d.line([(760, 1404), (1146, 1404)], WHITE, 1.5, stroke_opacity='.45')
d.text('MUUTOS', 788, 1456, M_FONT, 20, '#9ec3e8', track=.08)
d.text('−0,25 m', 788, 1528, M_FONT, 54, YELLOW, track=-.02)
d.line([(760, 1568), (1146, 1568)], WHITE, 1.5, stroke_opacity='.45')
d.text('PALAUTUS', 788, 1620, M_FONT, 20, '#9ec3e8', track=.08)
d.text('TI KLO 18', 788, 1676, M_FONT, 36, WHITE, track=.04)

d.save('neljannesmetri')
