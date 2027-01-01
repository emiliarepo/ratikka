"""Look both ways from the cabs and record the remaining street and platform walks."""
from base64 import b64decode
from io import BytesIO
import json
from pathlib import Path
import sys

from PIL import Image
from qa.immersion import TAKE, fly, open_game, ride
from qa.regional_selector import chromium, pinned_city
from qa.page.rail_probe import WALK

base = Path('.local/ci/views')
stage = Path('.local/ci/stage')
cases = json.loads(Path('qa/rail_views.json').read_text())
script = (TAKE.replace('else await s.prepare', 'else if(!v.skip)await s.prepare')
          .replace('waited<70', 'waited<(v.skip?4:26)').replace('const y=h<2?', 'const y=v.relative?')
          .replace('return {x,y,z,settled', 'return {x,y,z,graphics:a.settings.graphics,waited,settled'))

stops = """name=>{
  const all=Object.entries(player.game.routes).filter(([k,r])=>/^[IPAEUKLYZRT]-[01]$/.test(k)&&r.stops.some(o=>o.name===name))
  const keys=['I-0','P-0',...all.map(([k])=>k.replace(/-1$/,'-0'))]
  const k=keys.find(k=>all.some(([key])=>key===k))
  const want=k==='I-0'?['I-0','P-0']:[k,k?.replace(/-0$/,'-1')]
  return want.map(id=>all.find(([key])=>key===id)).filter(Boolean).map(([id,r])=>[id,r.stops.find(o=>o.name===name).s,r.stops.at(-1).s])
}"""
first = """name=>{
  const all=Object.entries(player.game.routes).filter(([k,r])=>/^[IPAEUKLYZRT]-[01]$/.test(k)&&r.stops.some(o=>o.name===name))
  const [k,r]=all.find(([k])=>k==='I-0')??all[0]
  return [k,r.stops.find(o=>o.name===name).s]
}"""


def photograph(page, errors, view, folder, label, level, hz=60, count=2):
    folder.mkdir(parents=True, exist_ok=True)
    print('Approaching', folder, label)
    data = page.evaluate(script, [view, 0 if level == 1 else 3, hz, count/hz])
    assert data['settled'] and data['graphics'] == level, (label, str(data)[:150])
    assert not errors, errors[:2]
    frame = Image.open(BytesIO(b64decode(data.pop('pixels'))))
    (folder/(label+'.json')).write_text(json.dumps(dict(camera=view, metrics=data)))
    frame.convert('RGB').save(folder/(label+'.jpg'), quality=96, subsampling=0)
    print(folder, label, data['waited'])


def cabs(page, errors, tag):
    folder = base/tag/'cab-rest'
    def save(name, key, at, hz=60):
        if not (folder/(name+'.jpg')).exists():
            photograph(page, errors, ride('cab', key, at, 13, speed=0), folder, name, 5, hz, 5)
    for key, at in [('12-0', 700), ('12-1', 7000)]:
        for hz in [15, 60]:
            save(f'Line {key} {hz}Hz', key, at, hz)
    names = cases if tag == 'real' else 'Pukinmäki Kivistö Malminkartano Kannelmäki Oulunkylä'.split()
    for name in names:
        pairs = page.evaluate(stops, name)
        assert len(pairs) == 2, (name, pairs)
        if name == 'Kauklahti':
            other = page.evaluate("""keys=>keys.map(k=>{
              const r=player.game.routes[k]
              return [k,r.stops.find(s=>s.name==='Kauklahti').s,r.stops.at(-1).s]
            })""", [key+'x' for key, _, _ in pairs])
            pairs.extend(other)
        for key, at, end in pairs:
            for delta in [-95, 65]:
                if 0 <= at+delta <= end+10:
                    save(f'{name} {key} {delta}', key, at+delta)


def station(page, errors, tag, device, level):
    for name, case in cases.items():
        last = None
        for dev, hour, label, eye, aim in case['frames']:
            if dev != device:
                continue
            folder = base/tag/name/device/('day' if hour == 13 else 'night')
            if (folder/(label+'.jpg')).exists() and (folder/'walks.json').exists():
                continue
            key, at = page.evaluate(first, name)
            view = fly(eye, aim, 76 if level == 1 else 68, hour, key=key, at=at, skip=hour == last, graphics=level)
            photograph(page, errors, view, folder, label, level)
            if not (folder/'walks.json').exists():
                routes = [{**r, 'plan': [case['points'][p] for p in r['plan']]} for r in case['paths']]
                walked = page.evaluate(WALK, dict(lifts=case['lifts'], routes=routes, hz=15 if level == 1 else 60))
                (folder/'walks.json').write_text(json.dumps(walked, ensure_ascii=False))
                print('arrivals', name, dev, hour, sum(t['status']=='ok' for t in walked), len(walked))
            last = hour


tag, job = sys.argv[1:]
level = 1 if job == 'phone' else 5
errors = []
web = Path('.local/before/web' if tag == 'real' else 'web')
with chromium() as browser, pinned_city(stage, web) as url:
    page = open_game(browser, url, errors, 800, level=level, phone=level == 1, day='2026-12-31')
    if job == 'cab':
        cabs(page, errors, tag)
    else:
        station(page, errors, tag, job, level)
    page.close()
    assert not errors, errors[:2]
