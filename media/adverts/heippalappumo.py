from draw import *

H_FONT, B_FONT = 'SourceSerif', 'PublicSans'
CORK, INK, PAPER = '#b99364', '#1d1915', '#fcf7dc'
d = Doc(CORK)

# Warm stairwell corkboard background with subtle frame moulding
d.rect(0, 0, 1200, 1800, d.grad((600, 760), None, [(0, '#caa677'), (.65, '#b69060'), (1, '#987346')], 1100))
# Corkboard dark wooden outer frame
d.rect(0, 0, 1200, 42, '#5c4128')
d.rect(0, 1758, 1200, 42, '#4a331e')
d.rect(0, 0, 42, 1800, '#533a23')
d.rect(1158, 0, 42, 1800, '#46301c')
# Subtle cork grain flecks (kept clean & lightweight for WebP)
for i in range(60):
    gx = 70 + (i * 197) % 1060
    gy = 70 + (i * 313) % 1660
    d.rect(gx, gy, 10 + i % 10, 5, '#8c683d' if i % 2 else '#d9bc92', 2, fill_opacity='.35')

# Slightly crooked photocopied pale-yellow A4 stairwell notice (the poster's hero!)
d.open(transform='rotate(-2.2 600 790)')
px, py, pw, ph = 136, 134, 928, 1260
# Paper drop shadow
d.rect(px + 14, py + 20, pw, ph, '#2e1f10', 4, fill_opacity='.36', filter=d.blur(18))
# Slightly yellowed A4 photocopy paper
d.rect(px, py, pw, ph, d.grad((px, py), (px + pw, py + ph), [(0, '#fffce6'), (.7, '#f8f0cf'), (1, '#efe4ba')]), 3)
d.rect(px, py, pw, ph, None, 3, stroke='#d6c99c', stroke_width=2)

# Translucent masking/sellotape strips at all four corners
for tx, ty, ang in ((px - 24, py + 12, -38), (px + pw - 96, py + 14, 36), (px - 20, py + ph - 48, 34), (px + pw - 96, py + ph - 44, -36)):
    d.rect(tx, ty, 124, 38, '#efe8ce', 2, fill_opacity='.72', stroke='#d4caaa', stroke_width=1.5, transform=f'rotate({ang} {tx+62} {ty+19})')

# Notice contents: classic Finnish passive-aggressive stairwell note!
d.text('HEIPPA!!!', px + 76, py + 178, H_FONT, 122, INK, track=-.02, opsz=60, wght=800)
d.rect(px + 76, py + 210, pw - 152, 5, INK)

d.lines([
    'Ystävällinen sävy.',
    'Kolme huutomerkkiä.',
], px + 76, py + 368, H_FONT, 88, 108, '#141210', track=-.03, opsz=60, wght=700)

d.lines([
    'Joku on taas jättänyt pyykkituvan oven',
    'raolleen ja käyttänyt väärää roska-astiaa.',
    'Emme osoittele ketään (kolmas kerros).',
], px + 76, py + 634, H_FONT, 42, 62, '#3a342c', track=-.01, opsz=36, wght=400)

# Hand-drawn polite passive-aggressive smiley + underlined sign-off
d.text('Aurinkoista viikkoa!', px + 76, py + 920, H_FONT, 54, INK, track=-.01, opsz=48, wght=600)
# Simple drawn smiley beside it
scx, scy = px + 636, py + 900
d.circ(scx, scy, 38, None, stroke=INK, stroke_width=5)
d.circ(scx - 13, scy - 10, 5, INK)
d.circ(scx + 13, scy - 10, 5, INK)
d.path(f'M{scx-18} {scy+6}Q{scx} {scy+24} {scx+18} {scy+6}', None, stroke=INK, stroke_width=5, stroke_linecap='round')

d.text('T: Naapuri', px + pw - 82, py + 1106, H_FONT, 64, INK, 'r', track=-.01, opsz=48, wght=700)
d.line([(px + pw - 384, py + 1124), (px + pw - 82, py + 1124)], INK, 5)
d.text('Ps. Olen myös ottanut valokuvan.', px + 76, py + 1196, H_FONT, 30, '#63594a', opsz=24, wght=500)
d.close()

# Bottom agency label card pinned cleanly below the note
d.rect(86, 1458, 1028, 250, '#1f1b16', 10)
d.text('Heippalappumo', 124, 1546, B_FONT, 60, '#f8e5a4', track=-.02, wght=800)
d.text('RAPPUKÄYTÄVÄVIESTINTÄÄ', 1076, 1538, B_FONT, 24, '#b8a98e', 'r', track=.1, wght=700)
d.lines([
    'Aloitus aina sanalla ”Heippa!” ja lopetus ”T: Naapuri”.',
    'Käsinkirjoitettu hymiö kuuluu peruspakettiin; laminointi lisämaksusta.',
], 124, 1614, B_FONT, 28, 44, '#e6dfd1', track=-.01, wght=400)

d.save('heippalappumo')
