from draw import *

H_FONT, B_FONT = 'Archivo', 'Figtree'
COLD_BG, WARM_BG = '#dceaf3', '#f7e6cf'
COLD_INK, WARM_INK, CHARCOAL = '#13507a', '#b94816', '#161c22'
d = Doc(COLD_BG)

# Split vertical climate background: +2 °C sleet platform (left) vs +23 °C heated train (right)
d.rect(0, 0, 600, 1800, d.grad((0, 0), (0, 1800), [(0, '#e5f1f8'), (1, '#cde1ee')]))
d.rect(600, 0, 600, 1800, d.grad((600, 0), (600, 1800), [(0, '#faf0e2'), (1, '#f1d5b4')]))
d.rect(598, 0, 4, 1800, '#ffffff', fill_opacity='.55')

# Left side: crisp diagonal sleet streaks (clear of the +2° card)
for sx, sy, ln in ((118, 704, 44), (212, 742, 38), (94, 836, 48), (192, 912, 38), (112, 1016, 46), (198, 1110, 42), (124, 1196, 38)):
    d.line([(sx, sy), (sx - ln * .38, sy + ln)], '#679dc2', 6, stroke_opacity='.55')
    d.circ(sx - ln * .38 - 4, sy + ln + 14, 5, '#ffffff', fill_opacity='.85')

# Right side: warm rising carriage heat waves
for hx in (976, 1034, 1092):
    d.path(f'M{hx} 1180Q{hx-22} 1100 {hx} 1020T{hx} 860T{hx} 700', None, stroke='#df7b38', stroke_width=6, stroke_opacity='.42', stroke_linecap='round')

# Temperature scale badges flanking the jacket
# Left: +2 °C platform
d.rect(66, 520, 186, 140, '#ffffff', 16, fill_opacity='.88')
d.text('+2°', 159, 608, H_FONT, 76, COLD_INK, 'c', track=-.03, wdth=90, wght=900)
d.text('LAITURI', 159, 644, B_FONT, 24, '#447091', 'c', track=.12, wght=700)

# Right: +23 °C train
d.rect(948, 520, 186, 140, '#ffffff', 16, fill_opacity='.88')
d.text('+23°', 1041, 608, H_FONT, 76, WARM_INK, 'c', track=-.04, wdth=88, wght=900)
d.text('VAUNU', 1041, 644, B_FONT, 24, '#a65c34', 'c', track=.12, wght=700)

# Hero technical Nordic shell parka centred across the split, half-unzipped
# Soft drop shadow
d.ell(600, 1298, 250, 26, '#141a20', fill_opacity='.16', filter=d.blur(12))
# Hood collar back
d.path('M482 586C498 518 702 518 718 586L690 660H510Z', '#1f2831')
# Sleeves (left & right)
d.path('M456 618L306 728L268 1094L356 1108L416 820L456 790Z', d.grad((268, 620), (456, 1100), [(0, '#333e49'), (1, '#1d242b')]))
d.path('M744 618L894 728L932 1094L844 1108L784 820L744 790Z', d.grad((744, 620), (932, 1100), [(0, '#2a333d'), (1, '#161b21')]))
# Velcro cuff tabs
d.rect(270, 1054, 88, 20, '#0f1317', 4, transform='rotate(8 314 1064)')
d.rect(842, 1054, 88, 20, '#0f1317', 4, transform='rotate(-8 886 1064)')
# Main jacket torso
d.path('M454 612L746 612L786 1254C786 1272 772 1284 754 1284H446C428 1284 414 1272 414 1254Z', d.grad((414, 612), (786, 1284), [(0, '#36424d'), (.5, '#252e36'), (1, '#181e24')]))
# Open V-neck exposing warm knit sweater inside (half-unzipped!)
d.poly([(518, 612), (682, 612), (600, 916)], '#c95c27')
# Sweater vertical rib lines
for rx in range(546, 658, 18):
    top_y = 616
    bot_y = 900 - abs(rx - 600) * 3.2
    if bot_y > top_y + 10:
        d.line([(rx, top_y), (rx, bot_y)], '#a34418', 4)
# Folded open lapels on both sides of the half-zip
d.poly([(518, 612), (464, 646), (510, 770), (600, 916)], '#1b2229')
d.poly([(682, 612), (736, 646), (690, 770), (600, 916)], '#161c22')
# Seam / zipper track from halfway down to hem + silver zipper pull stuck in the middle
d.rect(596, 912, 8, 372, '#0e1216')
for zy in range(924, 1276, 16):
    d.rect(594, zy, 12, 5, '#7e8994')
# Halfway zipper slider & bright orange pull-cord
d.rect(588, 898, 24, 34, '#cfd6dc', 5)
d.line([(600, 932), (618, 982)], '#ef6a24', 8)
d.circ(618, 986, 10, '#ef6a24')
# Side taped pockets + chest seam
d.line([(450, 964), (484, 1140)], '#0f1418', 9)
d.line([(750, 964), (716, 1140)], '#0f1418', 9)
d.line([(652, 796), (722, 796)], '#ef6a24', 6)
# High collar rim
d.path('M498 586Q600 622 702 586', None, stroke='#4b5966', stroke_width=6)

# Headline at top (bold condensed technical sans, symmetric margins)
d.lines(['Liian kuuma metrossa.', 'Liian kylmä kadulla.'], 600, 224, H_FONT, 104, 112, CHARCOAL, anchor='c', track=-.025, wdth=85, wght=900)
d.text('Ulkoilutakki suomalaiseen arkeen.', 600, 424, B_FONT, 44, '#394652', 'c', track=-.01, wght=600)

# Bottom band with crisp brand mark and small print
d.rect(0, 1348, 1200, 452, '#ffffff')
d.rect(0, 1348, 600, 10, COLD_INK)
d.rect(600, 1348, 600, 10, WARM_INK)
# Split circle brand mark
d.path('M98 1424a34 34 0 0 0 0 68Z', COLD_INK)
d.path('M98 1424a34 34 0 0 1 0 68Z', WARM_INK)
d.text('Välikeli', 156, 1484, H_FONT, 76, CHARCOAL, track=-.02, wdth=95, wght=900)
d.lines([
    'Testattu tarkasti +2 asteen räntäsateessa ja +23 asteen lähijunassa.',
    'Vetoketjua avataan ja suljetaan vähintään kolme kertaa matkalla.',
], 68, 1580, B_FONT, 35, 52, '#2d3742', track=-.01, wght=500)
d.text('Koot XS–XXL · Kolme vuodenaikaa yhdessä pysäkinvälissä.', 68, 1726, B_FONT, 30, '#6a7580', wght=500)

d.save('valikeli')
