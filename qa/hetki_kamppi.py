"""Simonkatu from both approach tracks, Valmet windows and platform ends."""
import argparse
import base64

from browser import ROOT, OUT, chromium, hardware, serve
from hetki import TAKE
from graphics import install

SHOTS = {
    'escape-seat': ('5-0', 'saloon', -24, 8, 13),
    'escape-return': ('5-1', 'saloon', -14, 6, 11.08),
    'escape-catch': ('5-1', 'saloon', -14, 6, 11.08),
    'escape-bunch': ('5-1', 'saloon', -14, 6, 11.08),
    'clock-cab': ('5T-0', 'cab', -31, 0, 11),
    'clock-return': ('5T-1', 'cab', -31, 0, 13.08),
    'disco-seat': ('7-0', 'saloon', -19, 8, 10),
    'disco-return': ('7-1', 'saloon', -10, 6, 15),
    'clock-seat': ('9-0', 'saloon', -19, 8, 17),
    'clock-window': ('9-1', 'saloon', -14, 6, 12.08),
    'escape-walk': ('9-0', 'walk', -3.1, 0, 12),
    'clock-walk': ('9-1', 'walk', 3.1, 0, 12),
    'disco-walk': ('9-0', 'walk', 3.1, 0, 10),
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--quality', type=int, choices=[0, 2])
    parser.add_argument('--hz', type=int, choices=[15, 60])
    args = parser.parse_args()
    with serve(ROOT/'web') as url, chromium() as client:
        for quality in ([args.quality] if args.quality is not None else [0, 2]):
            page = client.new_page(viewport=dict(width=960, height=540),
                                   is_mobile=not quality, has_touch=not quality)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            install(page)
            page.goto(url+'/?qa')
            page.wait_for_function('window.__ratikkaSmoke', timeout=80000)
            assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
            print(hardware(page), flush=True)
            page.evaluate("""quality=>{
              ratikka.loading=true
              Object.assign(ratikka.settings,{quality,weather:'clear',season:'summer',
                shadows:!!quality,optics:!!quality,reflections:!!quality})
            }""", quality)
            for hz in ([args.hz] if args.hz else [15, 60]):
                out = OUT/'kamppi'/f'q{quality}-{hz}'
                out.mkdir(exist_ok=True, parents=True)
                for name in args.names or SHOTS:
                    phase = {'escape-catch': 1.5, 'escape-bunch': 3.5}.get(
                        name, 1.65 if name.startswith('clock') else 0.7)
                    shot = page.evaluate(TAKE, ['H0232', *SHOTS[name], hz, phase])
                    (out/(name+'.png')).write_bytes(base64.b64decode(shot.pop('pixels')))
                    print(quality, hz, name, shot, flush=True)
            assert not errors, errors[:5]
            page.close()


if __name__ == '__main__':
    main()
