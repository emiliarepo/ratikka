"""The wide pictures of the screens over the concourse of Helsinki Central. Each fills one screen of 10.4 x 2.5 m."""
import io

from PIL import Image

from draw import Doc, OUT, mix

W, H = 2400, 576
WEB = OUT.parents[1] / 'web/adverts'
LIMIT = 46_000


def page(colour):
    return Doc(colour, W, H)


def sausage():
    """One sausage from edge to edge, and past them."""
    d = page('#ffd23f')
    y = 330
    d.rect(-40, y + 92, W + 80, 26, '#e0ab1c')
    body = d.grad((0, y - 100), (0, y + 100), [(0, '#e2603a'), (.32, '#c9411f'), (1, '#7d1f12')])
    d.rect(-60, y - 96, W + 120, 192, body)
    d.rect(-60, y - 66, W + 120, 16, '#f7a283', 8, opacity='.75')
    for x in range(60, W, 172):
        d.path(f'M{x} {y + 70}q34 -64 92 -134', None, stroke='#5f150c', stroke_width=15, stroke_linecap='round')
        d.path(f'M{x + 12} {y + 70}q34 -64 92 -134', None, stroke='#f08a63', stroke_width=4, stroke_linecap='round', opacity='.7')
    d.text('Vihdoin riittävän leveä paikka.', 60, 168, 'Caprasimo', 150, '#5a1409', track=-.02)
    d.text('Täysmitta', W - 60, 536, 'Caprasimo', 88, '#c8321a', 'r', track=-.01)
    d.text('10,4 metrin makkara. Myydään vain kokonaisena. Ei mahdu bussiin poikittain.', 60, 530, 'Figtree', 50, '#5a1409', wght=700)
    return d


def shoes():
    """A running shoe that has all the time in the world."""
    d = page('#f3f1ec')
    d.poly([(1500, 0), (W, 0), (W, H), (1290, H)], '#ff5a1f')
    d.text('Juna lähti jo.', 70, 240, 'Archivo', 232, '#141414', track=-.045, wdth=88, wght=900)
    d.text('Nyt ehdit sovittaa.', 76, 392, 'Archivo', 118, '#ff5a1f', track=-.03, wdth=88, wght=800)
    d.text('Jälkijuna', 76, 514, 'Archivo', 62, '#141414', track=-.01, wdth=125, wght=900)
    d.text('Kengät, joilla ei ole kiire.', 460, 514, 'Archivo', 50, '#6a665e', wdth=100, wght=500)
    d.ell(1890, 508, 380, 22, '#b53204')
    d.open(transform='translate(1500 96)')
    # sole, upper, tongue and heel
    d.path('M20 330Q10 398 60 404H742Q790 402 782 356Q650 352 560 336L60 320Z', '#ffffff')
    d.path('M22 372Q24 402 60 404H742Q784 402 783 372Z', '#141414')
    d.path('M34 330Q14 210 62 112Q96 82 132 118Q190 164 262 150Q318 82 372 60Q420 74 440 118Q520 214 650 246Q772 276 782 356Q700 366 560 344Q300 322 34 330Z', '#1c2f6b')
    d.path('M262 150Q318 82 372 60Q420 74 440 118L400 160Q330 196 262 150Z', '#0f1c45')
    d.path('M34 330Q14 210 62 112Q96 82 132 118Q150 230 128 326Z', '#ffd23f')
    d.path('M650 246Q772 276 782 356Q700 366 610 350Q600 292 650 246Z', '#ffd23f')
    for i in range(5):
        x, y = 404 + i * 44, 116 + i * 31
        d.line([(x, y), (x - 58, y + 60)], '#ffffff', 13)
    # an untied lace has walked off by itself
    d.path('M404 116Q470 40 540 90Q610 140 560 170Q500 190 520 110Q560 20 690 70Q800 110 850 60', None, stroke='#ffffff', stroke_width=11, stroke_linecap='round')
    d.path('M196 296Q330 300 430 218', None, stroke='#ffffff', stroke_width=20, stroke_linecap='round')
    d.close()
    return d


def suitcase():
    """A suitcase that has left without its owner."""
    d = page('#bfe3dc')
    d.rect(0, 452, W, 124, '#2f6f73')
    for x in range(1090, W, 210):
        d.rect(x, 508, 116, 10, '#8fc6c0', 5)
    # the way it has come
    for i in range(9):
        d.ell(1010 + i * 96, 455 - (i % 2) * 5, 26 - i, 7, '#8fb9b4', opacity=f'{.25 + .07 * i:.2f}')
    d.open(transform='translate(2016 74) rotate(9 140 220) scale(.94)')
    d.path('M70 60V-46H214V60', None, stroke='#24333a', stroke_width=16, stroke_linejoin='round')
    d.rect(0, 52, 284, 340, '#ef4056', 40)
    d.rect(0, 52, 60, 340, '#c42a40', 34)
    for x in (98, 152, 206):
        d.rect(x, 84, 14, 276, '#d23349', 7)
    d.rect(228, 108, 30, 52, '#ffe9a8', 5)
    d.circ(46, 412, 26, '#24333a')
    d.circ(238, 412, 26, '#24333a')
    d.circ(46, 412, 9, '#bfe3dc')
    d.circ(238, 412, 9, '#bfe3dc')
    d.close()
    for i, y in enumerate((130, 220, 310)):
        d.line([(1900 - i * 34, y), (1984 - i * 10, y)], '#ffffff', 12)
    d.text('Tuntee jo tien.', 70, 262, 'Gabarito', 250, '#14474b', track=-.035, wght=800)
    d.text('Itsenäinen matkalaukku. Lähtee, kun on valmis. Ei odota.', 78, 384, 'Gabarito', 66, '#14474b', wght=500)
    d.text('Omin Pyörin', 78, 546, 'Gabarito', 66, '#ffffff', wght=800)
    d.text('Omistaja myydään erikseen.', 480, 546, 'Gabarito', 48, '#cdeae5', wght=500)
    return d


def pigeons():
    """Nine pigeons at a meeting of their association."""
    d = page('#f4efe4')
    d.rect(0, 0, W, 16, '#3f5fa8')
    d.text('Olemme paikalla joka aamu.', 70, 176, 'Newsreader', 180, '#24304d', track=-.03, opsz=72, wght=600)
    d.rect(0, 488, W, 88, '#3f5fa8')
    d.rect(0, 480, W, 12, '#24304d')
    d.text('Laituripulut ry', 70, 550, 'Newsreader', 62, '#ffffff', opsz=36, wght=700)
    d.text('Uudet jäsenet tervetulleita. Murut mukaan.', W - 70, 548, 'Newsreader', 50, '#dfe6f6', 'r', opsz=24, wght=500)
    for i in range(9):
        x, flip = 168 + i * 258, -1 if i in (2, 6) else 1
        body = ['#8792a8', '#7a859d', '#9aa3b5'][i % 3]
        d.open(transform=f'translate({x} 484) scale({flip * 1.1} 1.1)')
        if i != 7:
            for f in (-14, 12):
                d.line([(f, -44), (f + 2, 0), (f + 18, 0)], '#d2603f', 7)
        else:
            d.line([(0, -44), (2, 0), (20, 0)], '#d2603f', 7)
        d.path('M-128 -58L-60 -96Q-20 -152 34 -150Q86 -146 80 -92Q70 -38 0 -36Q-54 -36 -128 -58Z', body)
        d.path('M-112 -62Q-70 -118 0 -116Q20 -80 -30 -58Q-70 -48 -112 -62Z', mix(body, '#24304d', .28))
        for k in (0, 26):
            d.path(f'M{-74 + k} -60Q{-54 + k} -86 {-44 + k} -106', None, stroke='#24304d', stroke_width=8)
        # neck and head; one member has found something on the ground
        d.path('M22 -146Q36 -206 70 -214Q104 -206 92 -160Q92 -124 74 -104Z', '#3d7a73')
        d.path('M30 -150Q62 -128 90 -150L80 -112Q56 -100 34 -122Z', '#8a5a9c')
        d.circ(74, -204, 27, mix(body, '#24304d', .2))
        d.poly([(98, -212), (128, -200), (98, -194)], '#3a3f4c')
        d.circ(82, -210, 8, '#ff8a3c')
        d.circ(82, -210, 3.6, '#16181f')
        if i == 4:
            # the chair
            d.path('M44 -228Q74 -260 104 -228Z', '#c0392b')
            d.rect(36, -232, 78, 9, '#8f2417', 4)
        d.close()
    return d


def weekend():
    """The weekend has been downloading since Monday."""
    d = page('#0f1320')
    d.text('Viikonloppua ladataan', 80, 190, 'Sora', 150, '#ffffff', track=-.04, wght=700)
    d.text('61 %', W - 80, 190, 'Sora', 150, '#7df0c0', 'r', track=-.04, wght=700)
    d.rect(80, 262, W - 160, 104, '#232a40', 52)
    d.rect(80, 262, round((W - 160) * .61), 104, d.grad((80, 0), (1500, 0), [(0, '#3a7bff'), (1, '#7df0c0')]), 52)
    step = (W - 160) / 7
    for i, day in enumerate(('ma', 'ti', 'ke', 'to', 'pe', 'la', 'su')):
        done = i < 4
        d.text(day, 80 + step * (i + .5), 438, 'Sora', 46, '#7df0c0' if done else '#5b6483', 'c', wght=600)
        if 0 < i:
            d.rect(80 + step * i - 2, 262, 4, 104, '#0f1320', opacity='.45')
    d.text('Aikaa jäljellä: yksi palaveri. Älä sammuta työpaikkaa.', 80, 530, 'Sora', 48, '#aab3cf', wght=400)
    return d


def travel():
    """A travel agency that sells the other half of the journey."""
    d = page('#fbe3c0')
    sky = d.grad((0, 0), (0, 400), [(0, '#f7a072'), (1, '#fbe3c0')])
    d.rect(1180, 0, W - 1180, H, sky)
    d.circ(1830, 330, 150, '#fff1d0')
    # home: one block of flats in a field, with one lit window
    d.path('M1180 430Q1500 380 1830 420T2400 400V576H1180Z', '#5f8a5a')
    d.path('M1180 500Q1600 450 2400 506V576H1180Z', '#3f6a47')
    d.rect(1700, 196, 260, 244, '#e9e2d3')
    d.rect(1960, 214, 66, 226, '#b9ae98')
    d.rect(1690, 184, 280, 16, '#8d8370')
    for r in range(4):
        for c in range(5):
            lit = r == 1 and c == 3
            d.rect(1720 + c * 47, 220 + r * 52, 30, 32, '#ffcf3f' if lit else '#5b6f84')
    d.rect(1816, 404, 32, 36, '#7b3f2a')
    d.path('M1832 440Q1800 500 1660 576H1960Q1880 500 1848 440Z', '#d9c9a6')
    for x, s in ((1420, 1), (1530, .8), (2170, 1.1), (2290, .85)):
        d.rect(x - 7 * s, 400, 14 * s, 50, '#6b4a2f')
        d.poly([(x, 400 - 190 * s), (x + 56 * s, 424), (x - 56 * s, 424)], '#2f5a40')
    d.text('Kotiin.', 80, 284, 'Fraunces', 290, '#7a2e1d', track=-.04, SOFT=100, WONK=1, opsz=144, wght=700)
    d.lines(['Suosituin kohteemme', 'jo vuodesta 1987.'], 86, 384, 'Fraunces', 70, 74, '#7a2e1d', SOFT=100, WONK=0, opsz=36, wght=500)
    d.text('Matkatoimisto Paluupuoli. Majoitus sisältyy hintaan.', 86, 540, 'Figtree', 42, '#8f5a3c', wght=700)
    return d


def notice():
    """It tells the truth: the screen shows every picture for ten seconds."""
    d = page('#ffffff')
    d.rect(0, 0, 500, H, '#d8232a')
    d.path('M250 92L424 420H76Z', None, stroke='#ffffff', stroke_width=34, stroke_linejoin='round')
    d.rect(233, 208, 34, 112, '#ffffff', 12)
    d.circ(250, 362, 21, '#ffffff')
    d.text('Huomio', 250, 516, 'Overpass', 72, '#ffffff', 'c', wght=800)
    d.lines(['Tämä mainos aiheuttaa', 'viivytyksiä.'], 580, 206, 'Overpass', 168, 168, '#16181c', track=-.035, wght=800)
    d.text('Arvioitu kesto 10 sekuntia. Korvaavaa mainosta ei ole järjestetty.', 586, 510, 'Overpass', 54, '#565b64', wght=500)
    return d


def empty():
    """The whole screen was cheaper than they thought."""
    d = page('#e9e4f4')
    d.lines(['Varasimme koko', 'näytön.'], 72, 150, 'Bricolage', 92, 92, '#3a2470', track=-.03, opsz=48, wdth=100, wght=700)
    d.text('Muuta asiaa ei ollut.', 72, 336, 'Bricolage', 52, '#6a54a6', track=-.01, opsz=24, wdth=100, wght=500)
    # a tape measure for the rest of it
    y = 470
    d.rect(72, y, W - 144, 62, '#ffd84a', 8)
    d.rect(72, y, W - 144, 62, None, 8, stroke='#c89a12', stroke_width=4)
    for i in range(105):
        x = 96 + i * (W - 216) / 104
        long = i % 10 == 0
        d.rect(x - 1.5, y, 3 if not long else 5, 36 if long else 16, '#3b2f08')
        if long:
            d.text(str(i // 10), x + 12, y + 54, 'Bricolage', 34, '#3b2f08', opsz=24, wdth=100, wght=700)
    d.text('Tyhjää. Meiltä.', W - 72, 418, 'Bricolage', 56, '#3a2470', 'r', track=-.02, opsz=48, wdth=100, wght=800)
    return d


PAGES = {'makkara': sausage, 'jalkijuna': shoes, 'laukku': suitcase, 'pulut': pigeons,
         'viikonloppu': weekend, 'kotiin': travel, 'huomio': notice, 'tyhjaa': empty}


def picture(image):
    small = image.resize((1600, 384), Image.LANCZOS)
    for quality in range(88, 60, -4):
        data = io.BytesIO()
        small.save(data, 'WEBP', quality=quality, method=6)
        if data.tell() < LIMIT:
            return data.getvalue()
    raise ValueError('This picture has too much detail')


if __name__ == '__main__':
    sheet = Image.new('RGB', (2 * 1220 + 20, -(-len(PAGES) // 2) * 312 + 20), '#77797b')
    for i, (name, draw) in enumerate(PAGES.items()):
        draw().save('laaja' + name)
        image = Image.open(OUT / f'png/laaja{name}.png').convert('RGB')
        data = picture(image)
        (WEB / f'laaja{name}.webp').write_bytes(data)
        print(len(data))
        sheet.paste(image.resize((1200, 288), Image.LANCZOS), (20 + i % 2 * 1220, 20 + i // 2 * 312))
    sheet.save(OUT / 'wide.png')
