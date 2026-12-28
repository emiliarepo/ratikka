from draw import *

H_FONT, B_FONT = 'Fraunces', 'Figtree'
TEAL, DARK, CREAM, NAVY = '#155e75', '#0e3746', '#f4efe3', '#1b2b3a'
d = Doc(CREAM)

# Upper tram/Metro interior wall + sunlit window behind the seat
d.rect(0, 0, 1200, 1140, d.grad((0, 0), (0, 1140), [(0, '#f7f2e7'), (1, '#e8e0cf')]))
# Curved transit window pane
wx, wy, ww, wh = 100, 496, 1000, 504
d.rect(wx - 16, wy - 16, ww + 32, wh + 32, '#c8c0b0', 48)
d.rect(wx, wy, ww, wh, d.grad((wx, wy), (wx, wy + wh), [(0, '#b5d6e6'), (.62, '#dcecf2'), (1, '#f1eadc')]), 36)
# Faint passing Helsinki rooftop silhouette in the window
kw = d.clip(f'<rect x="{wx}" y="{wy}" width="{ww}" height="{wh}" rx="36"/>')
d.open(clip_path=kw)
d.poly([
    (wx, wy + wh), (wx, wy + 340), (wx + 120, wy + 340), (wx + 120, wy + 286),
    (wx + 240, wy + 286), (wx + 240, wy + 348), (wx + 370, wy + 312), (wx + 490, wy + 312),
    (wx + 490, wy + 358), (wx + 660, wy + 358), (wx + 660, wy + 278), (wx + 810, wy + 278),
    (wx + 810, wy + 334), (wx + ww, wy + 334), (wx + ww, wy + wh),
], '#9ebbc9', fill_opacity='.55')
d.poly([(wx + 640, wy), (wx + 770, wy), (wx + 520, wy + wh), (wx + 390, wy + wh)], '#ffffff', fill_opacity='.22')
d.close()

# Brushed-steel transit grab-pole anchored neatly into a top ceiling bracket and lower seat frame
d.rect(982, 480, 26, 720, d.grad((982, 0), (1008, 0), [(0, '#a6afb6'), (.45, '#e8edf0'), (1, '#6f7880')]))
d.rect(972, 476, 46, 18, '#7a848c', 5)  # top window-frame clamp
d.rect(900, 820, 86, 18, d.grad((0, 820), (0, 838), [(0, '#dce2e6'), (1, '#859098')]), 6)  # horizontal side armrest rail

# Lower upholstered transit seat panel
d.rect(0, 1124, 1200, 676, DARK)
sx, sy, sw, sh = 176, 868, 728, 396
d.rect(sx - 18, sy - 18, sw + 36, sh + 36, '#b8824c', 44)  # birch plywood shell
d.rect(sx, sy, sw, sh, d.grad((sx, sy), (sx, sy + sh), [(0, '#1e748e'), (1, '#124e62')]), 32)
ks = d.clip(f'<rect x="{sx}" y="{sy}" width="{sw}" height="{sh}" rx="32"/>')
d.open(clip_path=ks)
for r in range(12):
    for c in range(20):
        fx = sx + 22 + c * 36 + (r % 2) * 18
        fy = sy + 20 + r * 32
        col = '#49a6bf' if (r + c) % 3 == 0 else ('#0d3b4a' if (r * 3 + c) % 4 == 0 else '#e4c36a')
        d.rect(fx, fy, 12, 5, col, 2, fill_opacity='.55' if col != '#e4c36a' else '.35')
d.close()

# Seat base ledge
d.rect(120, 1198, 840, 116, '#14556b', 28)
d.rect(120, 1198, 840, 24, '#247c96', 12)

# Hero backpack sitting comfortably upright on the window seat
d.ell(540, 1218, 226, 34, '#08242e', fill_opacity='.65', filter=d.blur(12))
d.path('M484 654C484 588 596 588 596 654', None, stroke='#7d4816', stroke_width=22, stroke_linecap='round')
# Relaxed shoulder straps draped casually beside the bag on the seat
d.path('M368 890C312 978 296 1126 322 1208C334 1236 376 1238 398 1214', None, stroke='#1a2b3c', stroke_width=32, stroke_linecap='round')
d.path('M712 890C764 974 786 1118 764 1202C754 1232 714 1234 692 1212', None, stroke='#1a2b3c', stroke_width=32, stroke_linecap='round')
# Small brass strap adjusters
d.rect(300, 1068, 36, 16, '#c79e4a', 4)
d.rect(746, 1068, 36, 16, '#c79e4a', 4)
# Main backpack body
d.path(
    'M356 806C356 686 436 636 540 636C644 636 724 686 724 806L744 1144C746 1196 706 1226 650 1226H430C374 1226 334 1196 336 1144Z',
    d.grad((340, 650), (744, 1220), [(0, '#eaa242'), (.52, '#d58225'), (1, '#9c5615')])
)
# Dark navy reinforced bottom
d.path('M340 1118H740L744 1148C746 1196 706 1226 650 1226H430C374 1226 334 1196 336 1148Z', NAVY)
# Top zip seam + pull
d.path('M388 730Q540 694 692 730', None, stroke='#824912', stroke_width=8, stroke_linecap='round')
d.rect(612, 718, 16, 42, '#cfd6dc', 5)
# Front zippered pocket
d.rect(404, 922, 272, 218, d.grad((404, 922), (676, 1140), [(0, '#f0ad50'), (1, '#bf701c')]), 26)
d.rect(404, 922, 272, 218, None, 26, stroke='#935214', stroke_width=4)
d.path('M426 972H654', None, stroke='#6e3c0e', stroke_width=7, stroke_linecap='round')
d.rect(584, 964, 14, 34, '#d9dfe4', 4)
# Leather diamond lash patch
d.rect(510, 814, 60, 60, '#784214', 8, transform='rotate(45 540 844)')
d.rect(526, 830, 10, 28, '#3d210a', 3)
d.rect(544, 830, 10, 28, '#3d210a', 3)

# Headline at top (bigger for crisp 120 px legibility)
d.lines(['Reputkin', 'väsyvät.'], 76, 206, H_FONT, 162, 150, DARK, track=-.035, SOFT=50, WONK=0, opsz=144, wght=800)
d.text('Oma ikkunapaikka ruuhka-aikaan.', 80, 434, B_FONT, 48, TEAL, track=-.015, wght=600)

# Bottom brand & small print over deep teal panel
d.rect(78, 1384, 62, 62, '#e4c36a', 14)
d.path('M98 1398v28h24v12', None, stroke=DARK, stroke_width=7, stroke_linecap='round', stroke_linejoin='round')
d.text('Laukunpaikka', 164, 1438, B_FONT, 72, '#ffffff', track=-.025, wght=800)
d.lines([
    'Hintaan sisältyy tiukka katse puhelimeen Pasilasta Kamppiin',
    'ja hämmentynyt huokaus, jos joku kysyy paikkaa.',
], 78, 1536, B_FONT, 38, 56, '#c7e3ec', track=-.01, wght=500)
d.text('Saatavilla myös junan neljän hengen loosissa.', 78, 1692, B_FONT, 34, '#88bac9', wght=500)

d.save('laukunpaikka')
