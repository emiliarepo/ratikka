from draw import *

H_FONT, B_FONT = 'Barlow', 'PublicSans'
SLATE, INK = '#1e2730', '#161d24'
d = Doc('#e7eaed')

# Top basement-signage dark enamel bar
d.rect(0, 0, 1200, 134, SLATE)
d.text('LINKOUSVUORO', 68, 91, H_FONT, 64, '#ffffff', track=.06)
d.text('PESUTUPA · A-RAPPU', 1132, 86, B_FONT, 34, '#a6b3bf', 'r', track=.08, wght=600)

# Headline
d.lines(['Tiistaina klo 06.00.', 'Kukaan ei tule.'], 68, 304, H_FONT, 142, 142, INK, track=-.01)

# Tactile Finnish laundry booking board (brushed stainless steel)
bx, by, bw, bh = 68, 526, 1064, 918
d.rect(bx + 10, by + 16, bw, bh, '#000000', 16, fill_opacity='.24', filter=d.blur(18))
d.rect(bx, by, bw, bh, d.grad((bx, by), (bx + bw, by + bh), [(0, '#dde2e6'), (.45, '#c4cbd1'), (1, '#a9b2ba')]), 14)
d.rect(bx, by, bw, bh, None, 14, stroke='#7f8992', stroke_width=4)

# Corner mounting screws
for sx in (bx + 28, bx + bw - 28):
    for sy in (by + 28, by + bh - 28):
        d.circ(sx, sy, 11, '#8c969f', stroke='#5e6770', stroke_width=2)
        d.line([(sx - 7, sy - 5), (sx + 7, sy + 5)], '#49525a', 3)

# Board header strip & grid (symmetric left/right padding inside plate)
days = ['MA', 'TI', 'KE', 'TO', 'PE', 'LA', 'SU']
slots = ['06–09', '09–12', '12–15', '15–18', '18–21']
gx0, gy0 = bx + 172, by + 114
cw, rh = 124, 150

d.rect(bx + 24, by + 48, bw - 48, 62, SLATE, 6)
d.text('AIKA', bx + 98, by + 91, B_FONT, 28, '#c5cfd8', 'c', track=.08, wght=700)
for i, day in enumerate(days):
    cx = gx0 + i * cw + cw / 2
    col = '#f4cb58' if day == 'TI' else '#ffffff'
    d.text(day, cx, by + 92, B_FONT, 34, col, 'c', track=.06, wght=800)

for r, slot in enumerate(slots):
    ry = gy0 + r * rh
    if r:
        d.rect(bx + 24, ry, bw - 48, 2, '#919ba4')
    d.text(slot, bx + 98, ry + rh / 2 + 12, B_FONT, 30, '#2a343e', 'c', track=.01, wght=700)
    for c in range(len(days)):
        cx = gx0 + c * cw + cw / 2
        cy = ry + rh / 2
        if r == 0 and c == 1:
            continue
        d.circ(cx, cy, 24, '#8d969f', stroke='#69737c', stroke_width=3)
        d.circ(cx, cy, 17, '#343c44')
        d.rect(cx - 4, cy - 11, 8, 22, '#171c21', 2)

for c in range(len(days)):
    lx_line = gx0 + c * cw
    d.rect(lx_line, by + 110, 2, bh - 156, '#919ba4')

# Gleaming brass booking lock (A 14) on Ti 06-09
lx = gx0 + 1 * cw + cw / 2
ly = gy0 + 0 * rh + rh / 2
d.ell(lx + 20, ly + 24, 52, 50, '#182026', fill_opacity='.48', filter=d.blur(11))
d.circ(lx, ly, 52, d.grad((lx - 38, ly - 38), (lx + 42, ly + 42), [(0, '#fae596'), (.42, '#dca935'), (1, '#7a5210')]))
d.circ(lx, ly, 43, d.grad((lx - 28, ly - 28), (lx + 28, ly + 28), [(0, '#fcf0bc'), (.58, '#d09f32'), (1, '#946818')]), stroke='#754e0d', stroke_width=2.5)
d.rect(lx - 4.5, ly + 13, 9, 18, '#4a3107', 2)
d.text('A 14', lx, ly + 5, B_FONT, 29, '#4c3208', 'c', track=.02, wght=800)

# Bottom small print (clean symmetric margins x=68..1132)
d.lines([
    'Varauslukko siirtyy itsestään ensi viikolle,',
    'jos myöhästyt neljä minuuttia. Edellisen asukkaan',
    'yksinäinen sukka jää koneeseen kaupan päälle.',
], 68, 1528, B_FONT, 36, 52, '#28333e', track=-.01, wght=500)
d.text('Taloyhtiön pesutupavälitys · Ei päivystystä', 68, 1730, B_FONT, 30, '#5a6875', track=.03, wght=600)

d.save('linkousvuoro')
