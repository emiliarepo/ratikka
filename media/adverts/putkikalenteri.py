from draw import *

H_FONT, B_FONT = 'RedHat', 'PublicSans'
WHITE, INK, RED, COPPER = '#f8f8f5', '#17191c', '#cc2b24', '#c26e3a'
d = Doc(WHITE)

# Gleaming vertical copper water pipe running down the left margin with brass elbow & wall clamps!
d.rect(86, 0, 56, 1800, d.grad((86, 0), (142, 0), [(0, '#8a451f'), (.3, '#e89d6b'), (.55, '#c66d37'), (1, '#6e3415')]))
# Pipe wall mounting brackets
for py in (220, 860, 1520):
    d.rect(72, py, 84, 24, d.grad((72, 0), (156, 0), [(0, '#997332'), (.5, '#ebd083'), (1, '#75551e')]), 4)
    d.circ(60, py + 12, 8, '#7a5c24')
# Brass shut-off valve wheel midway down the pipe!
d.rect(74, 1140, 80, 68, d.grad((74, 0), (154, 0), [(0, '#a67f35'), (.45, '#f0d68a'), (1, '#78571d')]), 8)
d.rect(152, 1164, 42, 20, '#8c6a28', 4)
d.rect(188, 1126, 22, 96, RED, 8)

# Right content column (x = 228..1132)
x0 = 228
# Top wall-calendar red header strip
d.rect(x0, 74, 904, 114, RED, 8)
d.text('PUTKIKALENTERI', x0 + 34, 147, H_FONT, 46, '#ffffff', track=.04, wght=800)
d.text('TALOYHTIÖN ENNUSTE', 1098, 143, B_FONT, 21, '#ffd7d4', 'r', track=.08, wght=700)

# Headline
d.lines(['Alkaa syksyllä.', 'Emme kerro', 'minä vuonna.'], x0, 336, H_FONT, 112, 118, INK, track=-.035, wght=900)

# Stark tear-off wall-calendar sheet: giant red "20??" + autumn month grid!
cx, cy, cw, ch = x0, 688, 904, 650
# Calendar shadow + thick white pad
d.rect(cx + 10, cy + 14, cw, ch, '#000000', 12, fill_opacity='.12', filter=d.blur(14))
d.rect(cx, cy, cw, ch, '#ffffff', 10, stroke='#cfd3d8', stroke_width=3)
# Spiral/ring binding holes across top of calendar pad
for hx in range(cx + 58, cx + cw - 30, 88):
    d.circ(hx, cy + 32, 12, '#e2e5e9', stroke='#9fa6b0', stroke_width=2)
    d.rect(hx - 5, cy - 12, 10, 44, '#5a626b', 4)

# Huge red tear-off year: 20??
d.text('20??', cx + cw / 2, cy + 342, H_FONT, 310, RED, 'c', track=-.05, wght=900)
d.rect(cx + 38, cy + 392, cw - 76, 3, '#d7dbe0')

# Three autumn month boxes (SYYS / LOKA / MARRAS) with crisp tentative ticks
months = [('SYYSKUU', 'Ehkä'), ('LOKAKUU', 'Viimeistään'), ('MARRASKUU', 'Siirretty')]
mw = (cw - 76 - 32) / 3
for i, (m, note) in enumerate(months):
    mx = cx + 38 + i * (mw + 16)
    my = cy + 422
    d.rect(mx, my, mw, 186, '#f4f5f7', 10, stroke='#c8ced6', stroke_width=2.5)
    d.rect(mx, my, mw, 50, INK if i != 2 else RED, 8)
    d.text(m, mx + mw / 2, my + 35, B_FONT, 24, '#ffffff', 'c', track=.06, wght=800)
    d.text(note, mx + mw / 2, my + 114, H_FONT, 32, INK, 'c', track=-.02, wght=700)
    d.text('07.01 poraus', mx + mw / 2, my + 158, B_FONT, 22, '#646d78', 'c', wght=500)

# Bottom small print
d.lines([
    'Sisältää porausäänen arkisin klo 07.01, väliaikaisen',
    'vesipisteen pihalla ja vedenkatkon tasan silloin,',
    'kun shampoo on päässä.',
], x0, 1440, B_FONT, 35, 52, INK, track=-.01, wght=500)
d.rect(x0, 1612, 904, 3, '#cfd4da')
d.text('Putkikalenteri — Pitkän tähtäimen asumisennuste.', x0, 1672, B_FONT, 30, '#5a636e', wght=600)
d.text('Avain luovutetaan etukäteen. Aikataulu elää.', x0, 1718, B_FONT, 27, '#7e8792', wght=500)

d.save('putkikalenteri')
