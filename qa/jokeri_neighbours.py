"""Run after registering createJokeriNeighbours as city.neighbours."""
import base64
import gzip
import json
import math
import subprocess

from browser import ROOT, OUT, chromium, serve
from jokeri_gallery import TAKE

SITES = {
    'tower': (None, [-7313, -5375], [-7326, -5360]),
    'bio': (None, [3767, -6379], [3752, -6382]),
    'clinic': (None, [4070, -6033], [4064, -6055]),
    'ogeli': (None, [974, -6558], [976, -6579]),
    'metro': (None, [7245, -4446], [7240, -4444]),
}
SHOT = TAKE.replace('s.city.jokeri.group','s.city.neighbours.group').replace(
    'cast=difference(s.hetki.group)', 'cast=0')


def audit():
    sites = json.loads(subprocess.check_output([
        'node', '--input-type=module', '-e',
        "import {sites} from './web/landmarks/jokeri-neighbours/sites.js'; console.log(JSON.stringify(sites))"
    ], cwd=ROOT))
    assert sites.keys() == SITES.keys()
    for name, site in sites.items():
        with gzip.open(ROOT/'web/city/tiles'/f"{site['cell']}.rc") as stream:
            tile = json.load(stream)
        b, = [b for b in tile['buildings'] if b['id'] == site['id']]
        assert any(w[0] == site['id'] for w in tile['walls']), name
        assert all(b[k] == site[k] for k in ('base','top')), name
        ring = b['rings'][0][0]
        for i,x,z,u,v in site['edges']:
            assert ring[i] == [x,z] and ring[(i+1)%len(ring)] == [u,v], (name,i)


def main():
    audit()
    out = OUT/'jokeri-neighbours'
    out.mkdir(exist_ok=True, parents=True)
    records = {}
    with serve(ROOT/'web') as url, chromium() as client:
        for quality in (0, 2):
            page = client.new_page(viewport=dict(width=640, height=360), is_mobile=not quality, has_touch=not quality)
            page.add_init_script(f"localStorage.setItem('ratikka.v1.preferences', JSON.stringify({{quality:{quality}}}))")
            page.goto(url+'/?qa')
            page.wait_for_function('window.__ratikkaSmoke', timeout=80000)
            assert page.evaluate('window.__ratikkaSmoke').startswith('PASS')
            page.evaluate("""q=>{
              ratikka.loading=true
              Object.assign(ratikka.settings,{quality:q,weather:'clear',
                shadows:!!q,optics:!!q,reflections:!!q})
            }""", quality)
            for name, site in SITES.items():
                for direction in (0, 1):
                    for view in ('walk','cab','saloon'):
                        for hz in (15, 60):
                            tag = f'{name}-{direction}-{view}-{quality}-{hz}'
                            result = page.evaluate(SHOT, [name,site,f'15-{direction}',view,hz])
                            (out/f'{tag}.png').write_bytes(base64.b64decode(result.pop('pixels')))
                            records[tag] = result
                            print(tag, result['landmark'], flush=True)
            for direction in (0, 1):
                for hz in (15, 60):
                    tag = f'control-{direction}-cab-{quality}-{hz}'
                    result = page.evaluate(SHOT,
                                           ['control', (None, [0,0], [0,0]), f'12-{direction}', 'cab', hz])
                    (out/f'{tag}.png').write_bytes(base64.b64decode(result.pop('pixels')))
                    assert result['landmark'] == 0, tag
                    records[tag] = result
            page.close()
    (out/'results.json').write_text(json.dumps(records, indent=2))
    for tag, result in records.items():
        if tag.endswith('-15'):
            assert math.dist(result['eye'], records[tag[:-2]+'60']['eye']) < .05, tag
        if '-walk-' in tag:
            assert result['landmark'] > 0, tag


if __name__ == '__main__':
    main()
