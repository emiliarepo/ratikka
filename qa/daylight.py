"""Serial clear summer comparisons using the live game and routebook cameras."""
import base64
import argparse
from PIL import Image, ImageChops
from browser import ROOT, OUT, serve, chromium, hardware
from routebook import TAKE, SHOTS

VIEWS = {
    'tram': ('12-0', 245, 29, 5.25, 2.24, 2, 1.3, 50, 13),
    'cab': ('12-0', 234, 0, 0, 0, 0, 0, 66, 13),
    'return': ('12-1', 1400, 35, 7, 2, 5, 3, 48, 13),
    'facade': ('12-1', 1400, 65, 24, 9, -35, 7, 58, 13),
    'forest': ('12-1', 1400, 35, 7, 7, 4, 6, 58, 13),
    'island': ('12-0', 5318, 25, 4.35, 1.75, 11, 1.42, 58, 13),
    'sea': ('12-0', 3834, -48, 32, 14, 30, 15, 51, 13),
    'cathedral': ('12-0', 200, 0, 0, 0, 0, 0, 49, 13),
    'tripla': SHOTS['tripla'],
    'park': SHOTS['park'],
    'valley': SHOTS['valley'],
    'hill': SHOTS['hill'],
    'juno': SHOTS['juno'],
    'morning': (*SHOTS['juno'][:-1], 8.5),
    'noon': (*SHOTS['juno'][:-1], 13),
    'bay': (*SHOTS['bay'][:-1], 14),
}
CATHEDRAL = dict(eye=dict(x=315,y=9.10,z=50), aim=dict(x=345,y=32,z=-56))


def fixed_camera(name):
    return {'cathedral': CATHEDRAL, 'forest': dict(side=-55)}.get(name)


def main(label, quality, hz):
    out = OUT/'daylight'/label
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as client:
        page = client.new_page(viewport=dict(width=960, height=600))
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke', timeout=80000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
        print(hardware(page), flush=True)
        for name, shot in VIEWS.items():
            fixed = fixed_camera(name)
            data = page.evaluate(TAKE, [shot, 'clear', 'summer', 'cab' if name == 'cab' else None,
                                       quality, hz, fixed])
            (out/(name+'.png')).write_bytes(base64.b64decode(data.pop('pixels')))
            with Image.open(out/(name+'.png')) as frame:
                red, green, blue = frame.convert('RGB').split()
                minimum = ImageChops.darker(red, ImageChops.darker(green, blue))
                white = sum(minimum.histogram()[250:])
                assert white < frame.width*frame.height*.001, (name, white)
            print(name, data, white, flush=True)
            assert not errors, errors[:5]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('label')
    parser.add_argument('quality', type=int, choices=[0, 1, 2], nargs='?', default=2)
    parser.add_argument('hz', type=int, choices=[15, 60], nargs='?', default=60)
    main(**vars(parser.parse_args()))
