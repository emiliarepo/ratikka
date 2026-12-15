"""Exercise the elevated court against the production landmark and walking surface."""
from base64 import b64decode
from math import atan2, cos, sin

from browser import ROOT, OUT, chromium, serve
from routebook import TAKE


def point(u, v, y):
    angle = atan2(25.411, 18.735)
    return dict(x=675.664 + cos(angle)*u - sin(angle)*v, y=y,
                z=990.428 + sin(angle)*u + cos(angle)*v)


def main():
    out = OUT/'harbour-court'
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as host, chromium() as client:
        page = client.new_page(viewport=dict(width=960, height=600))
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(host+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")', timeout=90000)
        for label, u, v, eye in [
            ('door', 40, 2.4, (44, 10.1)),
            ('post', -36, 6.96, (-40, 10.3)),
            ('planter', 52, 4.19, (49, 6.1))
        ]:
            fixed = dict(eye=point(*eye, 10.36), aim=point(u, v, 9.54))
            for quality in (0, 2):
                previous = None
                for hz in (15, 60):
                    data = page.evaluate(TAKE, [['2-0', 180, 0, 0, 0, 0, 0, 66, 13],
                                                'clear', 'summer', None, quality, hz, fixed])
                    (out/f'{label}-{quality}-{hz}.png').write_bytes(b64decode(data.pop('pixels')))
                    ok = page.evaluate("""([start, end, side])=>{
                      const ground=ratikka.game.ground
                      const p=ground.surface(start.x,start.z,start.y)
                      const wall=ground.surface(end.x,end.z,p.y)
                      const slide={...p}
                      return [p.kind,!p.blocked,wall.blocked,
                        !ground.move(p,end.x-p.x,end.z-p.z),
                        ground.move(slide,side.x-slide.x,side.z-slide.z)]
                    }""", [point(u, v+1, 8.7), point(u, v, 8.7), point(u+.5, v+1, 8.7)])
                    assert ok == ['bridge', True, True, True, True], (label, ok)
                    pos = tuple(data[k] for k in 'xyz')
                    assert previous is None or previous == pos
                    previous = pos
                    print(label, quality, hz, pos, ok, flush=True)
        assert not errors, errors


if __name__ == '__main__':
    main()
