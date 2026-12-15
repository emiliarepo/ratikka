"""Headless line 9 platform walks and moving camera samples, with line 12 controls."""
from base64 import b64decode
import argparse
import hashlib
import json
import subprocess
import sys

from browser import ROOT, OUT, chromium, serve
from linjat3 import SETUP

sys.path.insert(0, str(ROOT / 'tests'))
import service_acceptance as service

def queues():
    for name, prefix in [('paths', 'baa222724f6d'), ('traffic', '80863c6c2dde')]:
        packed = ROOT / 'web/city' / (name + '.rc')
        if not hashlib.sha256(packed.read_bytes()).hexdigest().startswith(prefix):
            raise ValueError(f'Check lane and rail indices against the new {name} file first')
    subprocess.run(['node', 'qa/line9_queues.mjs'], cwd=ROOT, check=True)


# Metres along the packed path, including the approach lead.
SCENES = {
    '12-0': [2390, 2902],
    '12-1': [4799, 5290],
    '9-0': [1088, 2718, 7676, 9368, 9753, 2653],
    '9-1': [157, 635, 2331, 4190, 7442, 8906, 9876, 3134],
}
DRIVE = """async ([key, distance, hz, view])=>{
  const a=window.ratikka,s=a.stage,g=a.game
  a.loading=true
  Object.assign(a.settings,{quality:2,season:'summer',weather:'clouds',resolution:1,
    shadows:true,optics:true,reflections:false})
  s.resize()
  await s.prepare({mode:'drive',key,s:distance,time:13*3600,view,seat:6})
  const start=g.train.s
  for(let i=0;i<4*hz;i++)g.advance(1/hz,{power:1})
  const frames=[]
  for(let i=1;i<=hz;i++){
    s.frame(1/hz,{power:.5})
    if(i===1||i===hz){
      if(s.gl.getError()||s.city.failed.size||g.key!==key||g.view!==view)
        throw Error('Failed scene '+key+' '+g.view)
      frames.push({s:g.train.s,eye:s.camera.position.toArray(),
        pixels:s.display.domElement.toDataURL('image/jpeg',.91).split(',')[1]})
    }
  }
  return {start,frames}
}"""


def save(out, name, result):
    (out / name).write_bytes(b64decode(result.pop('pixels')))
    print(name, json.dumps(result), flush=True)


POSTS = {'H0822', 'H0824', 'H0655', 'H0659', 'H0658', 'H0654', 'H0231'}


def post_check(page, name, path):
    x, z, u, v = path
    dx, dz = (u-x)/12, (v-z)/12
    probe = page.evaluate("""([x,z])=>{
      const p=ratikka.stage.city.ground.surface(x,z)
      return [p.kind,p.blocked,p.object?.width]
    }""", [x+1.45*dx, z+1.45*dz])
    print(name, 'post', probe, flush=True)
    assert probe[:2] == ['platform', True] and probe[2] < 2
    # Return to the same walking line immediately after the stop pole.
    points = [[x, z], [x-.55*dz, z+.55*dx],
              [x+3*dx-.55*dz, z+3*dz+.55*dx], [x+3*dx, z+3*dz], [u, v]]
    for route in (points, points[::-1]):
        for a, b in zip(route, route[1:]):
            walk = page.evaluate('q=>window.walk(q)', a+b)
            print(name, 'detour', a+b, walk, flush=True)
            assert walk['i'] == walk['n'], name


def inspect(page, out):
    page.locator('[data-do=drive]:visible').first.click()
    menu = service.directory(page, '#route-dir')
    for action in ('back', 'walk', 'launch', 'map'):
        page.locator(f'[data-do={action}]:visible').first.click()
    atlas = service.directory(page, '#find-dir')
    print('directory', menu['9'], atlas['9'], flush=True)
    assert menu['9'] == atlas['9']
    page.reload()
    page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")', timeout=80000)
    for key, distances in SCENES.items():
        for i, distance in enumerate(distances):
            for hz in (15, 60):
                view = 'saloon' if i == 1 or distance == 9368 else 'cab'
                result = page.evaluate(DRIVE, [key, distance, hz, view])
                assert result['frames'][1]['s'] > result['frames'][0]['s'] > result['start']
                for n, frame in enumerate(result['frames']):
                    frame['start'] = result['start']
                    save(out, f'{key}-{distance}-{view}-{hz}-{n}.jpg', frame)
    page.reload()
    page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")', timeout=80000)
    page.evaluate(SETUP, dict(low=False, skip=False))
    service.SHOTS.clear()
    service.WALKS.clear()
    service.CAB.clear()
    service.WINDOW.clear()
    service.PLATFORMS = {k: list(range(27)) for k in ('9-0', '9-1')}
    service.central_views(page)
    service.SHOTS['kamp-side'] = [-853.36,353.86,-855.77,13.5,381.71,65]
    service.WALKS['kamp-side'] = [-853.36,353.86,-861.83,366.6]
    failures = []
    for name, camera in service.SHOTS.items():
        shot = page.evaluate('q=>window.shoot(q)', camera)
        save(out, name + '.png', shot)
        if shot['blocked']:
            failures.append(name)
        path = service.WALKS[name]
        if name[-5:] in POSTS:
            post_check(page, name, path)
        for points in (path, path[2:] + path[:2]):
            try:
                walk = page.evaluate('q=>window.walk(q)', points)
                print(name, points, walk, flush=True)
                if walk['i'] != walk['n']:
                    print('straight obstruction', name, flush=True)
                    if name[-5:] not in POSTS:
                        failures.append(name)
            except Exception as error:
                print(name, points, error, flush=True)
                failures.append(name)
    assert not failures, failures


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--queues', action='store_true', help='report stationary queue probes only')
    if parser.parse_args().queues:
        queues()
        sys.exit()
    out = OUT / 'line9'
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT / 'web') as url, chromium() as client:
        page = client.new_page(viewport=dict(width=960, height=600))
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url + '/?qa')
        page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")', timeout=80000)
        inspect(page, out)
        assert not errors, errors
