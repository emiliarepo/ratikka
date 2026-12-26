"""Fetch the public-domain scans of docs/sources.md and pack them into the two texture arrays of the game.

    python3 scripts/materials.py --ktx PATH [--size 1024] [--out web/materials]

PATH is `ktx` of https://github.com/KhronosGroup/KTX-Software, 4.4. Downloads stay in .local/materials.
"""
import argparse
import hashlib
import io
import json
import subprocess
import tempfile
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT/'.local/materials'
HASHES = Path(__file__).with_name('materials.json')
HAVEN = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/{0}/{0}_{1}_2k.jpg'
AMBIENT = 'https://ambientcg.com/get?file={0}_2K-JPG.zip'
# In the order of the layers, which src/render/materials.ts knows too. `even` takes large stains out, so that no eye finds the repeat.
SCANS = [('PavingStones070', .8), ('concrete_pavement_02', .6), ('asphalt_04', .85), ('painted_plaster_wall', .75), ('brick_wall_10', .6),
         ('galvanized_sheet_metal', .24)]
WORK = 2048
LUMA = np.array([.2126, .7152, .0722], np.float32)


def fetch(url, name, known):
    path = CACHE/name
    if not path.is_file():
        request = urllib.request.Request(url, headers={'User-Agent': 'materials/1.0'})
        with urllib.request.urlopen(request, timeout=120) as reply:
            data = reply.read()
        CACHE.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    data = path.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    if known.setdefault(name, digest) != digest:
        raise SystemExit(f'{name} is not the file that was checked')
    return data


def pictures(name, known):
    """Colour, normal (OpenGL) and height or sheet roughness as pictures."""
    if name.startswith('Paving'):
        archive = zipfile.ZipFile(io.BytesIO(fetch(AMBIENT.format(name), name+'.zip', known)))
        files = [archive.read(f'{name}_2K-JPG_{part}.jpg') for part in ('Color', 'NormalGL', 'Displacement')]
    else:
        files = [fetch(HAVEN.format(name, part), f'{name}_{part}.jpg', known) for part in ('diff', 'nor_gl', 'rough' if name == 'galvanized_sheet_metal' else 'disp')]
    return [Image.open(io.BytesIO(data)) for data in files]


def array(image, mode):
    deep = image.mode.startswith('I')
    image = image if deep else image.convert(mode)
    if image.size != (WORK, WORK):
        image = image.resize((WORK, WORK), Image.LANCZOS)
    return np.asarray(image, np.float32)/(65535 if deep else 255)


def wide(a, share):
    """What is left of a repeating picture after a blur over this share of its side."""
    f = np.fft.fftfreq(WORK)
    keep = np.exp(-2*(np.pi*share*WORK)**2*(f[:, None]**2+f[None, :]**2))
    return np.fft.ifft2(np.fft.fft2(a)*keep).real


def layer(scan, known):
    name, even = scan
    colour, normal, height = pictures(name, known)
    c = array(colour, 'RGB')
    light = np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
    # Weeds in the joints become sand. They would be green in January too.
    green = np.clip((light[..., 1]-np.maximum(light[..., 0], light[..., 2]))/(light[..., 1]+1e-4)*6, 0, 1)[..., None]
    light = light*(1-green)+(light@LUMA)[..., None]*np.array([.86, .78, .68], np.float32)*green
    y = light@LUMA
    low = wide(y, .14)
    light *= ((low.mean()/low)**even)[..., None]
    # Every scan has the same mean, so that the colour of the city decides how bright a street is.
    light = np.clip(light*(.30/y.mean()), 0, 1)
    shown = np.where(light <= .0031308, light*12.92, 1.055*light**(1/2.4)-.055)
    h = array(height, 'L')
    n = array(normal, 'RGB')
    if name == 'galvanized_sheet_metal':
        return np.dstack([shown, h]), n[..., :2]
    h = h-.8*(wide(h, .14)-h.mean())
    a, b = np.percentile(h, [1, 99])
    return np.dstack([shown, np.clip((h-a)/(b-a), 0, 1)]), n[..., :2]


def resized(a, side):
    bands = [Image.fromarray(a[..., i].astype(np.float32), 'F').resize((side, side), Image.BOX if side*2 <= WORK else Image.LANCZOS)
             for i in range(a.shape[2])]
    return (np.clip(np.dstack([np.asarray(b) for b in bands]), 0, 1)*255+.5).astype(np.uint8)


def pack(ktx, layers, out, kind, options):
    with tempfile.TemporaryDirectory() as folder:
        files = []
        for i, pixels in enumerate(layers):
            files.append(Path(folder)/f'{i}.png')
            Image.fromarray(pixels, 'RGBA').save(files[-1], compress_level=1)
        subprocess.run([ktx, 'create', '--format', 'R8G8B8A8_'+kind, '--assign-tf', 'srgb' if kind == 'SRGB' else 'linear',
                        '--layers', str(len(files)), '--generate-mipmap', *options, *files, out], check=True)
    print(out.name, round(out.stat().st_size/1e6, 2), 'MB')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--ktx', required=True)
    parser.add_argument('--size', type=int, default=1024)
    parser.add_argument('--out', type=Path, default=ROOT/'web/materials')
    args = parser.parse_args()
    known = json.loads(HASHES.read_text()) if HASHES.is_file() else {}
    with ThreadPoolExecutor(2) as pool:
        done = list(pool.map(lambda scan: layer(scan, known), SCANS))
    args.out.mkdir(parents=True, exist_ok=True)
    pack(args.ktx, [resized(colour, args.size) for colour, _ in done], args.out/'colour.ktx2', 'SRGB',
         ['--encode', 'basis-lz', '--clevel', '2', '--qlevel', '185' if args.size <= 512 else '128'])
    # Two channels far apart, as every block format likes them best.
    slopes = [resized(slope, args.size//2) for _, slope in done]
    pack(args.ktx, [np.dstack([s[..., 0]]*3+[s[..., 1]]) for s in slopes], args.out/'slope.ktx2', 'UNORM',
         ['--encode', 'uastc', '--uastc-quality', '1', '--uastc-rdo', '--uastc-rdo-l', '3', '--zstd', '18'])
    HASHES.write_text(json.dumps(known, indent=1, sort_keys=True)+'\n')


if __name__ == '__main__':
    main()
