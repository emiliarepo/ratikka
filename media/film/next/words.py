"""Captions and the end card as still pictures. A film is put together without a browser."""
from pathlib import Path
import subprocess

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
FACES = HERE.parents[2]/'web/identity'
CREAM, INK, YELLOW = (252, 249, 235, 255), (1, 18, 24), (255, 205, 76, 255)
ADDRESS = 'ratikka.emiliarepo.dev'


def face(size, weight):
    font = ImageFont.truetype(FACES/'fonts/Manrope.ttf', round(size))
    font.set_variation_by_axes([weight])
    return font


def shade(size, height, dark):
    w, h = size
    column = Image.new('L', (1, h))
    top = round(h*(1-height))
    for y in range(top, h):
        column.putpixel((0, y), round(dark*(y-top)/(h-top)))
    cover = Image.new('RGBA', size, INK+(0,))
    cover.putalpha(column.resize(size))
    return cover


def write(cover, at, text, font, anchor='ls', fill=CREAM):
    """Words with a soft shadow, so that they read on snow and on night."""
    glow = Image.new('RGBA', cover.size, INK+(0,))
    ImageDraw.Draw(glow).text(at, text, font=font, anchor=anchor, fill=INK+(230,))
    cover.alpha_composite(glow.filter(ImageFilter.GaussianBlur(cover.width/190)))
    ImageDraw.Draw(cover).text(at, text, font=font, anchor=anchor, fill=fill)


def card(kind, text, small, width, folder):
    """One caption over an empty picture."""
    size = width, width*9//16
    k = width/960
    if kind == 'black':
        return Image.new('RGBA', size, (0, 0, 0, 255))
    if kind == 'end':
        cover = shade(size, 1, 120)
        logo = Image.open(logo_file(folder)).convert('RGBA')
        logo = logo.resize((round(500*k), round(500*k*logo.height/logo.width)))
        cover.alpha_composite(logo, ((size[0]-logo.width)//2, round(168*k)))
        write(cover, (size[0]/2, 344*k), ADDRESS, face(25*k, 700), 'ms')
        write(cover, (size[0]/2, 380*k), 'Free in your browser', face(19*k, 600), 'ms')
        write(cover, (size[0]/2, 497*k), 'Map data © OpenStreetMap contributors · HSL · City of Helsinki · National Land Survey of Finland', face(14*k, 580), 'ms')
        write(cover, (size[0]/2, 516*k), 'openstreetmap.org/copyright · '+ADDRESS+'/data', face(14*k, 580), 'ms')
        return cover
    if kind == 'fact':
        cover = shade(size, .27, 200).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        # Let the shade fall away before the cathedral dome.
        mask = Image.new('L', (size[0], 1))
        for x in range(size[0]):
            mask.putpixel((x, 0), round(255*min(1, max(0, (520-x/k)/150))))
        cover = Image.composite(cover, Image.new('RGBA', size), mask.resize(size))
        write(cover, (52*k, 77*k), text, face(33*k, 760))
        ImageDraw.Draw(cover).rounded_rectangle([52*k, 90*k, 114*k, 94*k], 2*k, fill=YELLOW)
        return cover
    plain = kind == 'place'
    cover = shade(size, .26 if plain else .45, 170)
    left = 500 if kind == 'right' else 52
    base = 540-48-(33 if small else 0)-(0 if plain else 15)
    write(cover, (left*k, base*k), text, face((33 if plain else 46)*k, 700 if plain else 760))
    if small:
        write(cover, (left*k, (base+33)*k), small, face(23*k, 600))
    if not plain:
        y = 540-46
        ImageDraw.Draw(cover).rounded_rectangle([left*k, y*k, (left+62)*k, (y+4)*k], 2*k, fill=YELLOW)
    return cover


def logo_file(folder):
    out = folder/'ratikka.png'
    if not out.exists():
        subprocess.run(['sips', '-s', 'format', 'png', '--resampleWidth', '1500', FACES/'ratikka.svg', '--out', out], check=True, capture_output=True)
    return out


def overlays(placed, width, fps, folder, first):
    """Inputs and filters that lay the captions over [all] and end in [v]."""
    inputs, chain, last = [], [], 'all'
    for n, (at, length, kind, text, small) in enumerate(placed):
        path = folder/f'words-{n}.png'
        card(kind, text, small, width, folder).save(path)
        inputs += ['-loop', '1', '-framerate', str(fps), '-t', str((length+1)/fps), '-i', path]
        # Half a picture early, or rounding brings some of them one picture late.
        t, end = (at-.5)/fps, (at+length-.5)/fps
        # Text and shade share the same alpha. Keep the end card up through the last frame.
        ramp = min(round(fps*.25), length//2)
        fade = f',fade=in:n={ramp}:alpha=1' if at else ''
        if kind != 'end':
            fade += f',fade=out:s={length-ramp}:n={ramp}:alpha=1'
        chain.append(f'[{first+n}:v]format=rgba{fade},setpts=PTS+{t}/TB[w{n}]')
        chain.append(f"[{last}][w{n}]overlay=eof_action=pass:enable='between(t,{t},{end})'[o{n}]")
        last = f'o{n}'
    return inputs, chain, last
