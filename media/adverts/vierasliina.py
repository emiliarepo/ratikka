from draw import *

H_FONT, B_FONT = 'InstrumentSerif', 'Jost'
LINEN, NAVY, CRIMSON = '#f4efe5', '#1b2633', '#b82924'
d = Doc(LINEN)

# Subtle Nordic bathroom plaster wall gradient
d.rect(0, 0, 1200, 1800, d.grad((600, 500), None, [(0, '#faf6ee'), (.65, '#f2ece0'), (1, '#e7dfd0')], 1150))
# Delicate hairline framing border like a Scandinavian textile catalogue
d.rect(48, 48, 1104, 1704, None, stroke='#d2c7b4', stroke_width=2)

# Top brand lockup (understated editorial)
d.text('VIERASLIINA', 600, 128, B_FONT, 34, '#6b6355', 'c', track=.34, wght=500)
d.line([(470, 152), (730, 152)], '#c7bba7', 2)

# Tall editorial serif headline
d.lines(['Älä kuivaa tähän.', 'Tämä on vieraspyyhe.'], 600, 314, H_FONT, 148, 142, NAVY, anchor='c', track=-.01)

# Brass wall hook & cast shadow
d.ell(616, 616, 38, 38, '#5a4e3c', fill_opacity='.22', filter=d.blur(12))
d.circ(600, 594, 34, d.grad((574, 568), (626, 620), [(0, '#edd48d'), (.55, '#bd9642'), (1, '#7d5f1f')]))
d.circ(600, 594, 24, d.grad((580, 574), (620, 614), [(0, '#f4e0a8'), (1, '#a98232')]))
# Small hanging cotton loop from peg to towel
d.path('M588 616L600 666L612 616', None, stroke='#c7bca8', stroke_width=9, stroke_linejoin='round')

# Soft drop shadow under the hanging waffle towel
d.rect(366, 678, 486, 668, '#4a4031', 12, fill_opacity='.16', filter=d.blur(20))

# Immaculately folded hanging waffle-weave guest towel
tx, ty, tw, th = 360, 660, 480, 672
d.rect(tx, ty, tw, th, d.grad((tx, ty), (tx + tw, ty + th), [(0, '#ede5d6'), (.5, '#e2d7c5'), (1, '#d3c5ae')]), 8)
# Subtle vertical centre fold shadow (two neat halves)
d.rect(tx + tw / 2 - 4, ty, 8, th, '#c3b49b', fill_opacity='.35')
# Waffle-weave embossed grid clipped inside the towel
kt = d.clip(f'<rect x="{tx}" y="{ty}" width="{tw}" height="{th}" rx="8"/>')
d.open(clip_path=kt)
for r in range(26):
    for c in range(19):
        wx, wy = tx + 14 + c * 24, ty + 16 + r * 24
        if wy > ty + th - 68:
            continue
        d.rect(wx, wy, 14, 14, '#cfc2ac', 2, fill_opacity='.55')
        d.rect(wx + 2, wy + 2, 10, 10, '#f7f2e7', 1, fill_opacity='.45')
# Woven decorative horizontal border bands near hem
d.rect(tx, ty + th - 76, tw, 12, '#cbbda4')
d.rect(tx, ty + th - 56, tw, 6, '#cbbda4')
d.rect(tx, ty + th - 14, tw, 14, '#c4b59c')
d.close()
d.rect(tx, ty, tw, th, None, 8, stroke='#bfb096', stroke_width=2.5)

# Tiny crimson woven side care-tag sticking out of the right edge: EI KOSKETUSTA
d.rect(tx + tw - 2, ty + 476, 178, 52, CRIMSON, 4)
d.text('EI KOSKETUSTA', tx + tw + 86, ty + 511, B_FONT, 20, '#ffffff', 'c', track=.08, wght=600)

# Quiet small print below
d.lines([
    'Käsipyyhkeitä kävijöille, jotka eivät koskaan tule.',
    'Tavallinen pyyhe on kuivausrummussa vuodesta 2019.',
    'Pyyhkeen koskettaminen purkaa takuun ja ystävyyden.',
], 600, 1456, B_FONT, 36, 54, '#2d3744', anchor='c', track=-.005, wght=400)
d.text('100 % puuvilla · Pesu 60 °C (ei tarpeen)', 600, 1692, B_FONT, 28, '#7a7162', 'c', track=.08, wght=500)

d.save('vierasliina')
