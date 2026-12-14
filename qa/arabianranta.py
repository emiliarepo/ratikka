"""Run both Arabia approaches with the real car, stock tiles and WebGL renderer."""
import gzip
import json

from browser import ROOT, OUT, chromium, serve, hardware
from civic import PREPARE
from stage import INIT, PAGE

VIEWS = [
    ('mall-cab', '6-0', 7130, -1, [1198, 12, -3692]),
    ('mall-window', '8-1', 980, 24, [1189, 12, -3684]),
    ('factory-cab', '8-0', 4850, -1, [1639, 29, -4304]),
    ('factory-window', '6-1', 354, 23, [1601, 13, -4147]),
]
STREET = {
    'shops': ([1184, 7.4, -3715], [1198, 12, -3692], 59, 13),
    'stack': ([1598, 8.3, -4255], [1640, 24, -4304], 42, 13),
    'south': ([1675, 6.1, -4170], [1682, 14, -4189], 61, 13),
    'east': ([1742, 5.9, -4225], [1733, 13, -4225], 59, 13),
}


def register(route):
    source = (ROOT/'web/landmarks/south.js').read_text()
    if 'arabianranta/index.js' not in source:
        source = "import {factory, centre, createArabiaFactory, createArabiaCentre} from './arabianranta/index.js';\n" + source
        sites = ''.join(
            f'site({key}.x,{key}.z,{key}.radius,()=>createArabia{key.title()}(mobile?0:quality),(b,c)=>b.update(c.night)),\n'
            for key in ('factory', 'centre'))
        assert 'site(reiheri.x' in source
        source = source.replace('site(reiheri.x', sites+'site(reiheri.x')
    route.fulfill(body=source, content_type='text/javascript')


def run():
    with gzip.open(ROOT/'web/city/paths.rc') as stream:
        routes = json.load(stream)['routes']
    with serve(ROOT/'web') as url, chromium() as browser:
        for tier in (0, 2):
            out = OUT/'arabianranta'/str(tier)
            out.mkdir(exist_ok=True, parents=True)
            page = browser.new_page(viewport={'width': 960, 'height': 576})
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route(url+'/kit', lambda r: r.fulfill(body=PAGE, content_type='text/html'))
            page.route(url+'/landmarks/south.js', register)
            page.goto(url+'/kit')
            print(tier, hardware(page), flush=True)
            page.evaluate(INIT.replace('horizon,sky,1', f'horizon,sky,{tier}'))
            page.evaluate(PREPARE, {v[1]: routes[v[1]] for v in VIEWS})
            for name, key, distance, seat, target in VIEWS:
                for hz in (15, 60):
                    for step in range(hz//15+1):
                        s = distance + 8*(step/hz-1/15)
                        page.evaluate('v=>ride(v)', [name, key, s, seat, target])
                    page.screenshot(path=out/f'{name}-{hz}.jpg', quality=94)
                assert (out/f'{name}-15.jpg').read_bytes() == (out/f'{name}-60.jpg').read_bytes(), name
            for name, view in STREET.items():
                page.evaluate('v=>street(v)', view)
                page.screenshot(path=out/f'{name}.jpg', quality=94)
            assert not page.evaluate('r.display.getContext().getError()')
            assert not errors, errors
            page.close()
            print(out, flush=True)


if __name__ == '__main__':
    run()
