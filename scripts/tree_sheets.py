"""Pack what src/town/flora/atlas.ts paints for a phone, once for each season, so that no phone paints it.

    npm run build && python3 scripts/tree_sheets.py --ktx PATH [--seasons winter ...] [--out web/materials/trees]

PATH is `ktx` of https://github.com/KhronosGroup/KTX-Software, 4.4. Run it after every change of the painter or of the
models of the trees. A test compares both with tree_sheets.json, which this writes too.
"""
import argparse
import base64
import io
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT/'qa'))
from browser import chromium, serve  # noqa: E402
from graphics import kit  # noqa: E402

PAINTED = Path(__file__).with_suffix('.json')
SEASONS = 'spring', 'summer', 'autumn', 'winter'
# The empty space between bare twigs has a trace of brown, of which a canvas keeps red. Blocks that hold both came out redder than
# the painting. With this one the twigs have the same colour as in the painting, close by and in its smaller copies.
RED, BROWN = (109, 73, 73, 7), (106, 77, 75, 7)
OPTIONS = '--encode', 'basis-lz', '--clevel', '2', '--qlevel', '255'
# The photograph of the bark comes after the first painting, which then starts again.
PAINT = """async season=>{
  const {atlas}=await import('/town/flora/atlas.js'),{species,model}=await import('/town/flora/trees.js')
  const map=atlas(species.map((_,i)=>model(i)),()=>season),first=map.version
  while(map.version===first)await new Promise(requestAnimationFrame)
  const picture=map.image.toDataURL('image/png')
  map.dispose()
  return picture.slice(picture.indexOf(',')+1)
}"""


def paintings(seasons):
    with serve(ROOT/'web') as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 430, 'height': 932}, has_touch=True, is_mobile=True)
        kit(page, url)
        for season in seasons:
            pixels = np.array(Image.open(io.BytesIO(base64.b64decode(page.evaluate(PAINT, season)))).convert('RGBA'))
            yield season, traced(pixels)


def traced(pixels):
    """Blocks of the packer hold one tint. Trunks came out orange in autumn and green in spring from the trace of leaves beside them,
    so near a trunk the trace gets the tint of the wood and stays as bright."""
    pixels[(pixels == RED).all(-1)] = BROWN
    crowns = pixels[len(pixels)//2:]
    far, nearest = distance_transform_edt(crowns[..., 3] < 128, return_indices=True)
    wood, trace = crowns[tuple(nearest)][..., :3].astype(int), crowns[..., :3].astype(int)
    tinted = np.clip(wood+((trace-wood)@[.299, .587, .114])[..., None], 0, 255)
    beside = (crowns[..., 3] == 7) & (np.ptp(trace, -1) > 40) & (np.ptp(wood, -1) < 30) & (far < 12)
    crowns[beside, :3] = tinted[beside]
    return pixels


def smaller(pixels):
    """The next mip as a graphics card makes it: the mean of four texels in linear light."""
    c = pixels.astype(np.float64)/255
    c[..., :3] = np.where(c[..., :3] <= .04045, c[..., :3]/12.92, ((c[..., :3]+.055)/1.055)**2.4)
    c = (c[::2, ::2]+c[1::2, ::2]+c[::2, 1::2]+c[1::2, 1::2])/4
    c[..., :3] = np.where(c[..., :3] <= .0031308, c[..., :3]*12.92, 1.055*c[..., :3]**(1/2.4)-.055)
    return (c*255+.5).astype(np.uint8)


def mips(pixels):
    while True:
        yield pixels
        if len(pixels) == 1:
            return
        pixels = smaller(pixels)


def pack(ktx, pixels, out, options):
    # A canvas goes to the graphics card upside down, and a packed picture as it is. Told that these are colours for the eye,
    # the packer would save on hue.
    levels = list(mips(pixels[::-1]))
    with tempfile.TemporaryDirectory() as folder:
        files = [Path(folder)/f'{i}.png' for i in range(len(levels))]
        for file, level in zip(files, levels):
            Image.fromarray(level).save(file, compress_level=1)
        subprocess.run([ktx, 'create', '--format', 'R8G8B8A8_UNORM', '--assign-tf', 'linear', '--levels', str(len(files)),
                        *options, *files, out], check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--ktx', required=True)
    parser.add_argument('--seasons', nargs='+', choices=SEASONS, default=SEASONS)
    parser.add_argument('--out', type=Path, default=ROOT/'web/materials/trees')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    for season, pixels in paintings(args.seasons):
        out = args.out/f'{season}.ktx2'
        pack(args.ktx, pixels, out, OPTIONS)
        print(out.name, round(out.stat().st_size/1e6, 2), 'MB', flush=True)
    script = "import {phonePaintings} from './tests/fixtures/phone-painting.mjs';console.log(JSON.stringify(await phonePaintings(),null,1))"
    painted = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', script], cwd=ROOT))
    known = json.loads(PAINTED.read_text()) if PAINTED.is_file() else {}
    PAINTED.write_text(json.dumps(known | {season: painted[season] for season in args.seasons}, indent=1)+'\n')


if __name__ == '__main__':
    main()
