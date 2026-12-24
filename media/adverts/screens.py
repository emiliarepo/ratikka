"""The still pictures of the screens in the Metro trains. The game writes the changing text over them."""
import io
import math

from PIL import Image

from draw import Cam, Doc, OUT, mix

W, H = 864, 1108
WEB = OUT.parents[1] / 'web/adverts'


def page(colour):
    return Doc(colour, W, H)


def cafe(open_):
    d = page('#f6e7c8' if open_ else '#2b3a4a')
    wall, ink = ('#e4572e', '#3b1d14') if open_ else ('#33475a', '#aebdca')
    # a counter window that a train passes
    d.rect(0, 0, W, 610, wall)
    for i in range(9):
        d.path(f'M{i * 96} 96h96v66a48 48 0 0 1 -96 0Z', ('#fff4dc' if i % 2 else '#b83c1c') if open_ else ('#4b6074' if i % 2 else '#28384a'))
    d.rect(70, 236, 724, 300, '#ffdf9a' if open_ else '#1b2733')
    if open_:
        for x in (150, 432, 714):
            d.path(f'M{x} 236V292', None, stroke='#3b1d14', stroke_width=5)
            d.path(f'M{x - 40} 326Q{x - 34} 288 {x} 286Q{x + 34} 288 {x + 40} 326Z', '#3b1d14')
        for i, x in enumerate((130, 250, 380, 520, 660)):
            d.ell(x + 30, 470, 60, 14, '#ffffff')
            if i % 2:
                d.path(f'M{x - 8} 416h76q0 48 -38 50q-38 -2 -38 -50Z', '#ffffff')
                d.path(f'M{x + 66} 426q26 0 18 18q-6 10 -24 8', None, stroke='#ffffff', stroke_width=8)
            else:
                d.path(f'M{x - 18} 464a48 40 0 0 1 96 0Z', '#c07a35')
                d.path(f'M{x} 440q30 -26 60 0', None, stroke='#8a4f1c', stroke_width=7)
    else:
        for i in range(9):
            d.rect(70, 236 + i * 33, 724, 27, mix('#5a6f82', '#41566a', i / 9))
    d.rect(40, 520, 784, 40, ink if open_ else '#4b6074')
    d.text('Kahvila Seuraava', 432, 76, 'Caprasimo', 66, '#fff4dc' if open_ else '#7f93a5', 'c')
    if open_:
        d.lines(['Vain yhden pysäkin', 'päässä.'], 432, 740, 'Caprasimo', 82, 96, ink, anchor='c', track=-.02)
        d.text('Kahvi 2,90 €. Tuore pulla.', 432, 960, 'Figtree', 44, ink, 'c', wght=600)
        d.text('Avoinna, kunnes saavumme.', 432, 1026, 'Figtree', 38, '#8a4f2c', 'c', wght=500)
    else:
        d.text('Se oli siinä.', 432, 790, 'Caprasimo', 116, '#f6e7c8', 'c', track=-.02)
        d.text('Kiitos, että melkein kävit.', 432, 900, 'Figtree', 46, ink, 'c', wght=600)
        d.text('Seuraava kahvila on seuraavalla pysäkillä.', 432, 1026, 'Figtree', 36, '#8296a8', 'c', wght=500)
    return d


def skip():
    """An advert like any other. Its button is written by the game."""
    d = page('#0d0f12')
    d.rect(0, 0, W, 830, d.grad((430, 380), None, [(0, '#7b5136'), (.6, '#3a2419'), (1, '#120c0a')], 720))
    d.rect(0, 610, W, 220, d.grad((0, 610), (0, 830), [(0, '#4c2f1f'), (1, '#1a100b')]))
    d.ell(432, 700, 220, 32, '#0c0705')
    d.path('M272 420H592Q590 640 500 676H364Q274 640 272 420Z', d.grad((272, 0), (592, 0), [(0, '#ffffff'), (.6, '#e6dccd'), (1, '#9f9181')]))
    d.path('M588 460q110 -10 84 78q-24 60 -118 54', None, stroke='#cfc3b2', stroke_width=26)
    d.ell(432, 420, 160, 30, '#cabda9')
    d.ell(432, 424, 142, 23, '#2e160b')
    d.text('Haalea', 432, 210, 'Bitter', 150, '#f7e9d3', 'c', track=-.03, wght=800)
    d.text('Kahvia, joka on odottanut.', 432, 290, 'Bitter', 46, '#e0c6a4', 'c', wght=500)
    d.rect(0, 822, W, 10, '#5b5f66')
    d.rect(0, 822, 260, 10, '#ffcc33')
    d.text('Mainos', 48, 906, 'Figtree', 42, '#ffcc33', wght=700)
    d.text('Mainoksen kesto on 5 sekuntia matkan loppuun asti.', 48, 1060, 'Figtree', 33, '#8d939c', wght=500)
    return d


def cookies():
    """What the advert sells can no longer be seen."""
    d = page('#14b8a0')
    for i in range(18):
        a = i * math.pi / 9
        d.poly([(432, 560), (432 + 1100 * math.cos(a), 560 + 1100 * math.sin(a)), (432 + 1100 * math.cos(a + .17), 560 + 1100 * math.sin(a + .17))], '#22d0b4')
    d.text('Se on täällä', 432, 104, 'Unbounded', 78, '#ffffff', 'c', track=-.04, wght=800)
    d.path('M180 210Q432 60 690 210Z', '#ff7a45')
    d.circ(800, 600, 96, '#ffd23e')
    d.circ(60, 760, 110, '#ff7a45')
    d.path('M330 1090q100 -70 210 0v30h-210Z', '#7c3aed')
    d.rect(54, 176, 756, 850, '#06443b', 34, fill_opacity='.4', filter=d.blur(18))
    d.rect(54, 160, 756, 850, '#ffffff', 34)
    d.lines(['Tämä näyttö', 'käyttää evästeitä.'], 100, 268, 'Onest', 70, 80, '#15171c', track=-.04, wght=800)
    d.lines(['Niiden avulla tiedämme, että', 'katsoit mainosta, jota tämä', 'ilmoitus peittää.'], 102, 446, 'Onest', 43, 58, '#4b505c', track=-.015, wght=400)
    d.rect(100, 632, 664, 128, '#1d4ed8', 22)
    d.text('Hyväksy kaikki', 432, 714, 'Onest', 54, '#ffffff', 'c', track=-.02, wght=700)
    d.rect(100, 784, 664, 104, None, 22, stroke='#b8bdc9', stroke_width=4)
    d.text('Vain välttämätön matka', 432, 851, 'Onest', 42, '#4b505c', 'c', wght=600)
    d.text('Kaiteeseen tarttuminen on suostumus.', 432, 954, 'Onest', 34, '#7b8190', 'c', wght=400)
    return d


def update():
    d = page('#1f1147')
    d.rect(0, 0, W, H, d.grad((700, 200), None, [(0, '#4a2aa8'), (1, '#170c38')], 1100))
    d.lines(['Näyttö', 'päivittyy.'], 56, 610, 'SpaceGrotesk', 124, 124, '#ffffff', track=-.05, wght=700)
    d.text('Älä poistu junasta.', 60, 818, 'SpaceGrotesk', 56, '#c9b8ff', track=-.02, wght=500)
    d.lines(['Päivitys aloitetaan alusta', 'pääteasemalla.'], 60, 1010, 'SpaceGrotesk', 38, 50, '#9a86dd', wght=400)
    return d


def title():
    d = page('#0c1116')
    d.rect(0, 0, W, H, d.grad((432, 380), None, [(0, '#2d4450'), (1, '#0a0e12')], 760))
    for i in range(7):
        k = .74 ** i
        d.rect(432 - 380 * k, 400 - 300 * k, 760 * k, 600 * k, None, stroke=mix('#9fc0c8', '#22343c', i / 7), stroke_width=max(2, 7 * k))
    d.rect(0, 560, W, 548, d.grad((0, 560), (0, 1000), [(0, ('#0a0e12', 0)), (.5, ('#0a0e12', .92)), (1, '#0a0e12')]))
    d.text('VÄLIASEMA', 432, 760, 'Cinzel', 122, '#f1e6cf', 'c', track=.02, wght=600)
    return d


def film(sky, base):
    d = page('#000000')
    k = d.clip('<rect x="0" y="120" width="864" height="640"/>')
    d.open(clip_path=k)
    d.rect(0, 120, W, 640, d.grad((0, 120), (0, 760), [(0, sky), (1, base)]))
    return d


def framed(d):
    d.rect(0, 120, W, 640, d.grad((432, 420), None, [(0, ('#000000', 0)), (.6, ('#000000', .12)), (1, ('#000000', .68))], 620))
    d.close()
    return d


def back(d, x, y, k, coat, hair, hat=None):
    """Somebody from behind."""
    d.open(transform=f'translate({x} {y}) scale({k})')
    d.path('M-112 250Q-122 60 -72 24Q0 -6 72 24Q122 60 112 250Z', coat)
    d.path('M-28 30Q0 48 28 30V-14H-28Z', '#c79a7c')
    d.path('M-56 -50Q-56 -122 0 -122Q56 -122 56 -50Q50 8 0 8Q-50 8 -56 -50Z', hair)
    if hat:
        d.path('M-62 -62Q-64 -150 0 -150Q64 -150 62 -62Q0 -40 -62 -62Z', hat)
        d.rect(-66, -80, 132, 30, mix(hat, '#ffffff', .18), 12)
    d.close()


def platform():
    d = film('#33474c', '#182226')
    for i in range(9):
        d.rect(i * 100 - 10, 200, 92, 210, mix('#3f585e', '#2b3e44', (i % 3) / 3))
    d.rect(0, 420, W, 90, '#0d1316')
    d.rect(0, 416, W, 7, '#8fa7ab')
    d.rect(0, 510, W, 260, '#4a5557')
    d.rect(0, 510, W, 16, '#d8b13a')
    d.rect(0, 150, W, 22, '#eaf3ee')
    d.rect(0, 172, W, 60, d.grad((0, 172), (0, 232), [(0, ('#eaf3ee', .4)), (1, ('#eaf3ee', 0))]))
    back(d, 300, 500, 1.06, '#5b3a2a', '#8c8f90')
    back(d, 590, 516, 1.0, '#7d1f2b', '#3a2418', '#c7a24a')
    d.rect(120, 640, 640, 44, '#8a5a31', 8)
    d.rect(120, 640, 640, 10, '#b57f4d', 5)
    return framed(d)


def window():
    d = film('#1b2430', '#10161e')
    d.rect(150, 160, 564, 470, '#0a1420')
    for i in range(46):
        x, y = 160 + i * 83 % 545, 170 + i * 137 % 440
        d.circ(x, y, 3 + i % 4 * 2.5, ('#f2c14e', '#e7e2cf', '#d8533e', '#6fa7c9')[i % 4], fill_opacity='.55')
    for i in range(30):
        x = 160 + i * 61 % 545
        d.path(f'M{x} {170 + i * 97 % 300}q4 60 -3 110', None, stroke='#b9d3e0', stroke_width=2.4, stroke_opacity='.5')
    # the boy, and the boy in the window
    back(d, 470, 560, 1.0, '#35543f', '#a77843')
    d.open(opacity='.34')
    d.circ(330, 372, 62, '#e0b592')
    d.path('M268 360Q270 296 330 296Q392 298 392 360Q330 322 268 360Z', '#a77843')
    d.path('M222 640Q226 460 330 446Q434 460 438 640Z', '#35543f')
    d.close()
    d.rect(130, 140, 604, 26, '#8b9599')
    d.rect(130, 626, 604, 34, '#8b9599')
    d.rect(130, 140, 26, 520, '#737d81')
    d.rect(708, 140, 26, 520, '#737d81')
    return framed(d)


def mitten():
    """The evidence: a right hand."""
    d = film('#5e4630', '#2f2116')
    c = Cam((0, 4.6, 5.2), (0, .2, 0), 1050, 432, 470, (.3, .9, .4))
    c.box((-4, -.3, -3), (4, 0, 3), '#7a5636')
    c.draw(d)
    d.ell(450, 560, 250, 60, '#1c120a', fill_opacity='.55')
    d.open(transform='translate(432 440) rotate(-24)')
    hand = 'M-92 170L-100 -60Q-98 -190 0 -192Q98 -190 100 -60L96 30Q126 -30 160 -26Q196 -14 178 34Q150 92 92 120V170Z'
    d.path(hand, '#b3202b')
    k = d.clip(f'<path d="{hand}"/>')
    d.open(clip_path=k)
    for j in range(-9, 8):
        for i in range(-5, 9):
            if (i + j) % 4 == 0 or (i - j) % 4 == 0:
                d.path(f'M{i * 22} {j * 22}l10 8l10 -8v10l-10 8l-10 -8Z', '#f5e7d2')
    d.close()
    d.rect(-104, 164, 208, 66, '#f5e7d2', 10)
    for i in range(9):
        d.rect(-96 + i * 23, 168, 7, 58, '#d8c5a6')
    d.close()
    return framed(d)


PICTURES = {
    'ruutukahvila': cafe(True), 'ruutukahvilaohi': cafe(False), 'ruutuohita': skip(), 'ruutuevasteet': cookies(),
    'ruutupaivitys': update(), 'ruutusarja': title(), 'ruutulaituri': platform(), 'ruutuikkuna': window(), 'ruutulapanen': mitten(),
}

if __name__ == '__main__':
    import resvg_py
    sheet = Image.new('RGB', (5 * 460, 2 * 580), '#77797b')
    for i, (name, doc) in enumerate(PICTURES.items()):
        image = Image.open(io.BytesIO(bytes(resvg_py.svg_to_bytes(svg_string=doc.svg(), width=W, height=H)))).convert('RGB').resize((W // 2, H // 2), Image.LANCZOS)
        image.save(WEB / f'{name}.webp', quality=84, method=6)
        sheet.paste(image, (14 + i % 5 * 460, 13 + i // 5 * 580))
    sheet.save(OUT / 'screens.png')
