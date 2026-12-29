from draw import *

H_FONT, B_FONT = 'Lexend', 'Manrope'
MINT, TEAL, DARK, CORAL = '#dff1e9', '#145a52', '#10302c', '#d65a47'
d = Doc(MINT)

# Calm Nordic clinic / counselling pastel-mint gradient
d.rect(0, 0, 1200, 1800, d.grad((600, 620), None, [(0, '#eaf7f1'), (.7, '#d8eee4'), (1, '#c3e2d5')], 1150))

# Top quiet clinic badge
d.rect(76, 76, 332, 54, TEAL, 27)
d.text('PUHELUVALMENNUS', 242, 111, B_FONT, 22, '#ffffff', 'c', track=.12, wght=700)

# Headline at top
d.lines(['Soita huomenna.', 'Harjoittele tänään.'], 76, 286, H_FONT, 114, 126, DARK, track=-.035, wght=700)

# Centrepiece: crisp circular clinic plate with a coiled telephone cord tied into an anxious knot!
cx, cy = 600, 884
d.circ(cx, cy, 344, '#ffffff', fill_opacity='.72')
d.circ(cx, cy, 344, None, stroke='#a6d1c0', stroke_width=3)

# Coiled dark-teal telephone cord entering from bottom-left, looping nervously into a tight knot, ending at a small handset
# Base smooth cord path with decorative coil rings drawn along a Bezier-ish loop
pts = []
# Entry curve -> tight nervous pretzel knot -> exit to handset
for i in range(180):
    t = i / 179
    if t < 0.25:
        u = t / 0.25
        x = 290 + u * 230
        y = 1140 - u * 230 - math.sin(u * math.pi) * 40
    elif t < 0.78:
        u = (t - 0.25) / 0.53
        ang = u * 4 * math.pi
        r = 110 + 38 * math.sin(u * 3 * math.pi)
        x = cx + r * math.cos(ang - 0.6)
        y = cy + r * 0.78 * math.sin(ang - 0.6)
    else:
        u = (t - 0.78) / 0.22
        x = 678 + u * 182
        y = 856 - u * 184
    pts.append((x, y))

# Draw soft shadow of the coiled cord
d.line([(x + 8, y + 12) for x, y in pts], '#0a2925', 22, stroke_opacity='.12')
# Draw coiled loops along the curve
for i in range(0, len(pts) - 2, 2):
    x1, y1 = pts[i]
    x2, y2 = pts[i + 2]
    dx, dy = x2 - x1, y2 - y1
    ln = math.hypot(dx, dy) or 1
    nx, ny = -dy / ln, dx / ln
    # Alternating small coil arcs perpendicular to path
    d.line([(x1 - nx * 13, y1 - ny * 13), (x2 + nx * 13, y2 + ny * 13)], TEAL, 8)
    d.line([(x1 - nx * 9, y1 - ny * 9), (x2 + nx * 9, y2 + ny * 9)], '#278075', 3)

# Classic minimal landline receiver floating calmly at top-right of the circle
d.open(transform='rotate(-38 872 652)')
d.path('M792 652C792 612 952 612 952 652L940 682H906L898 656H846L838 682H804Z', DARK)
d.circ(820, 676, 16, DARK)
d.circ(924, 676, 16, DARK)
d.close()

# Subtle speech-rehearsal pill tucked near bottom of circle
d.rect(368, 1142, 464, 66, '#ffffff', 33, stroke=TEAL, stroke_width=3)
d.text('”Hei, tässä on...”  (4 ×)', 600, 1186, H_FONT, 30, TEAL, 'c', track=-.01, wght=500)

# Bottom brand & small print
d.text('Soittoharjoitus', 76, 1384, H_FONT, 72, TEAL, track=-.03, wght=700)
d.lines([
    'Käymme läpi aloituksen ”Hei, tässä on...” neljä kertaa',
    'ennen kuin päätät kuitenkin lähettää sähköpostia.',
], 76, 1470, B_FONT, 36, 54, DARK, track=-.01, wght=500)

# Punchline clinic hours box (phone only, impossible window!)
d.rect(76, 1590, 1048, 122, '#ffffff', 16, stroke='#9bc9b7', stroke_width=3)
d.circ(124, 1651, 14, CORAL)
d.text('Asiakaspalvelu vain puhelimitse:', 158, 1642, B_FONT, 30, DARK, wght=700)
d.text('ma–pe klo 10.15–10.45 (ei takaisinsoittoa).', 158, 1684, B_FONT, 30, '#44635d', wght=500)

d.save('soittoharjoitus')
