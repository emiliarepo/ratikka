"""Run the western extension against its archived trunk on loopback only."""
import argparse
from contextlib import contextmanager
import gzip
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Event

from compiler.metro_west_extension import compile_west_extension
from qa.browser import ROOT, chromium, hardware, serve
from qa.metro_planner import launch_metro, select_metro
from scripts.package_site import pinned_html

REVISION = '2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb'
COMPACT_TERRAIN = '6b5df094c907f405d2bf5bf4c29225c9fbc599d4e13f5ab346c726d5a14ac780'
REGIONAL_TERRAIN = '4fdd13868edcbc90baa9e0528b56fef17e0e81a1e570c75b10155990160e2cf2'
KIVEN_TERRAIN = 'b49cd5cd28204459b20e004ebd28c03cfd4c6223546081b98a51a27b1cc2095e'
MATINKYLA = '88170567afbef46fb7d4774e4ee60735711559025c4cbe98c089d0055585e15d'
KIVENLAHTI = '0e815b3299828e669fc951d47a3b9a68880efefd3c028d84b6d54dbd61dfaf2b'


@contextmanager
def western_city(local=ROOT / '.local', matinkyla=None, kivenlahti=None, *, terrain=None, candidate=None):
    local = local.resolve()
    city = local / 'geometry20'
    if candidate is not None:
        candidate = candidate.resolve()
        city = candidate / 'trunk'
        terrain = candidate / 'city'
        matinkyla = candidate / 'matinkyla.json'
        kivenlahti = candidate / 'kivenlahti.json'
    if sha256((city / 'release.json').read_bytes()).hexdigest() != REVISION:
        raise ValueError('Expected the archived geometry20 city')
    inner = matinkyla.read_bytes() if matinkyla is not None else None
    outer = kivenlahti.read_bytes() if kivenlahti is not None else None
    if terrain is not None:
        terrain = terrain.resolve()
        manifest = sha256((terrain / 'city.json').read_bytes()).hexdigest()
        if candidate is not None and manifest != COMPACT_TERRAIN:
            raise ValueError('Expected the compact regional city')
        if manifest in {KIVEN_TERRAIN, REGIONAL_TERRAIN, COMPACT_TERRAIN}:
            if (inner is None or sha256(inner).hexdigest() != MATINKYLA or
                    outer is None or sha256(outer).hexdigest() != KIVENLAHTI):
                raise ValueError('This bake requires both pinned western supplements')
        elif manifest not in {
            '82b72051d026096e5eb62a5d35c76da6db99555e39cc9fa9bccfb62324e4a1f6',
            'ec99cdce941eac2fc3e56ea8db886646a88bff750aa0dd641c71c0875ed319c3',
        }:
            raise ValueError('Expected a pinned Matinkylä, Kivenlahti or regional bake')
    if inner is None:
        with gzip.open(city / 'metro.rc') as file:
            supplement = compile_west_extension(json.load(file), local / 'sources')
        body = json.dumps(supplement, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
        inner = (body + '\n').encode()
    with TemporaryDirectory() as folder:
        root = Path(folder)
        web = ROOT / 'web'
        for path in web.iterdir():
            if path.name not in {'city', 'trunk', 'index.html', 'matinkyla.json', 'kivenlahti.json'} and not path.name.startswith('.'):
                (root / path.name).symlink_to(path)
        html = (web / 'index.html').read_bytes()
        if terrain is None:
            releases = root / 'city' / 'r'
            releases.mkdir(parents=True)
            (releases / REVISION).symlink_to(city)
            html = pinned_html(html, 'aeeddbe6', REVISION)
        else:
            (root / 'city').symlink_to(terrain)
            (root / 'trunk').symlink_to(city)
        (root / 'index.html').write_bytes(html)
        (root / 'matinkyla.json').write_bytes(inner)
        if outer is not None:
            (root / 'kivenlahti.json').write_bytes(outer)
        with serve(root) as url:
            west = 'kivenlahti' if kivenlahti is not None else 'matinkyla'
            yield url + '/?qa&west=' + west + ('&localTerrain' if terrain is not None else '')


def check_matinkyla(url):
    with chromium() as browser:
        page = browser.new_page(viewport={'width': 920, 'height': 580})
        page.set_default_timeout(120_000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url, wait_until='commit')
        page.wait_for_function('window.__ratikkaSmoke && window.ratikka?.subway')
        print(hardware(page))
        select_metro(page, 'ride', 3, 1, 'M1', time='21:45')
        launch_metro(page, 'ride', 'M1')
        page.locator('#load').wait_for(state='hidden')
        result = page.evaluate("""async () => {
          const {stage,metro}=ratikka, j=metro.journey
          if(![4685,4732].includes(stage.meta.cells.length) || !j.service.throughService || j.station.fi!=='Tapiola')
            throw Error('Expected the local bake and a through service at Tapiola')
          const run=j.train.run, calls=[]
          for(let i=0;i<420*60;i++){
            j.advance(1/60,{})
            if(j.train?.run!==run)throw Error('Lost the through train')
            if(j.train.stop!==undefined && calls.at(-1)!==j.station.fi)calls.push(j.station.fi)
            if(j.train.stop===run.last)break
          }
          if(calls.join()!=='Tapiola,Urheilupuisto,Niittykumpu,Matinkylä')throw Error('Calls: '+calls)
          metro.render(stage.display,1/60,false)
          const {x,z,tx,tz}=j.route.pose(j.train.s)
          await stage.city.prepare({x,z,tx,tz})
          const key=Math.floor(x/192)+'_'+Math.floor(z/192)
          const mesh=stage.city.layers.terrain.getObjectByName('maa '+key)
          if(!stage.city.ground.tiles.has(key)||!mesh?.geometry.attributes.position.count)
            throw Error('Missing terrain above the train at '+key)
          const surface=stage.city.ground.surface(x,z)
          if(surface.kind==='water'||!Number.isFinite(surface.y))throw Error('Missing land at '+key)
          return {train:run.id,calls,key,height:surface.y}
        }""")
        if errors:
            raise RuntimeError(errors)
        print(result)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--local', type=Path, default=ROOT / '.local', help='directory containing geometry20')
    parser.add_argument('--matinkyla', type=Path, help='use pinned Matinkylä JSON instead of compiling')
    parser.add_argument('--kivenlahti', type=Path, help='extend to Kivenlahti with the pinned second JSON')
    parser.add_argument('--terrain', type=Path, help='serve the matin40, matin-fixed21, kiven92 or regional bake')
    parser.add_argument('--candidate', type=Path, help='compact regional directory with city, trunk and supplements')
    parser.add_argument('--check', action='store_true', help='ride M1 and check terrain above Matinkylä')
    args = parser.parse_args()
    if args.check and (not args.terrain or args.kivenlahti):
        parser.error('--check requires --terrain and a Matinkylä terminus')
    with western_city(args.local, args.matinkyla, args.kivenlahti, terrain=args.terrain, candidate=args.candidate) as url:
        if args.check:
            check_matinkyla(url)
            raise SystemExit
        print(url, flush=True)
        try:
            Event().wait()
        except KeyboardInterrupt:
            pass
