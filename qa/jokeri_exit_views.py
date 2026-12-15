"""Replay a selected exit in the live session and compare fixed views at both rates."""
import argparse
import base64
import json
import hashlib
import math
from pathlib import Path

from browser import ROOT, chromium, serve

REPLAY = """async ({key,points,hz,stairs})=>{
  const a=window.ratikka,s=a.stage,g=a.game,ground=s.city.ground
  a.loading=true
  Object.assign(a.settings,{quality:0,season:'summer',weather:'clear',resolution:1,
    shadows:false,optics:false,reflections:false,reduced:true})
  s.resize()
  const [x,y,z]=points[0]
  await s.prepare({mode:'walk',view:'walk',time:43200,key,point:{x,y,z}})
  const p=g.walker
  const landing=ground.surface(x,z,y)
  if(landing.blocked||landing.kind!=='platform'||Math.abs(landing.y-y)>.4)throw Error('Wrong landing '+key)
  // Map spawn has no level hint. Start on the tested door landing below the roof.
  Object.assign(p,{x,y:landing.y,z})
  const shots=[]
  function save(view,eye,target){
    const [x,y,z]=eye
    s.lens.free={x,y:y+1.65,z,yaw:Math.atan2(x-target[0],z-target[2]),pitch:-.11,fov:66}
    s.frame(0,{})
    const data=s.display.domElement.toDataURL('image/jpeg',.87).split(',')[1]
    if(!data||s.gl.getError()||s.city.failed.size)throw Error('Failed scene '+key)
    shots.push({view,data,eye:s.camera.position.toArray(),aim:s.forward.toArray(),fov:s.camera.fov})
  }
  save('exit',points[0],points.at(-1))
  if(stairs){
    save('stairs',points.at(-4),points.at(-2))
    save('down',points.at(-2),points.at(-3))
  }
  let blocked=false
  for(const [u,,v] of points.slice(1)){
    const gap=()=>Math.hypot(u-p.x,v-p.z)
    let steps=Math.ceil((gap()/1.76+1)*hz)
    while(gap()>.13&&steps-->0){
      p.bearing=Math.atan2(u-p.x,p.z-v)
      g.advance(1/hz,{forward:1})
    }
    if(gap()>.13){blocked=true;break}
  }
  const [u,h,v]=points.at(-1),q=ground.surface(u,v,h)
  save('return',[u,q.y,v],points[0])
  return {shots,blocked,actual:[p.x,p.y,p.z],kind:ground.surface(p.x,p.z,p.y).kind}
}"""


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('walks', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--all', action='store_true', help='Replay every supplied case')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    data = json.loads(args.walks.read_text())
    if hashlib.sha256((ROOT/'web/city/paths.rc').read_bytes()).hexdigest() != data['paths']:
        raise ValueError('Replay belongs to another city')
    cases = [('H0745', 0, 'w345608047', None), ('H0744', 0, 'w1006092772', None),
             ('E0765', 0, 'w98280230', 'w708499768'), ('E0770', 0, 'w693001079', None),
             ('E0771', 1, 'w693001079', None), ('E0774', 0, 'w718856423', None),
             ('E0775', 0, 'w718856418', None)]
    selected = data['rows']
    if not args.all:
        selected = [next(r for r in selected if (r['code'], r['end'], r['way'], r['via']) == case)
                    for case in cases]
    with chromium() as client, serve(ROOT/'web') as url:
        page = client.new_page(viewport=dict(width=800, height=450))
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url+'/?qa', timeout=120000)
        page.wait_for_function('window.__ratikkaSmoke', timeout=120000)
        if not page.evaluate('window.__ratikkaSmoke').startswith('PASS'):
            raise RuntimeError('Client smoke failed')
        for index, row in enumerate(selected):
            code = row['code']
            label = f"{index}-{code}-{row['end']}-{row['way']}" if args.all else code
            reference = None
            for hz in (15, 60):
                result = page.evaluate(REPLAY, dict(key=row['key'], points=row['points'], hz=hz,
                                                    stairs=row.get('stairs', False)))
                if 'forward' in row:
                    expected, = [t['end'] for t in row['forward'] if t['hz'] == hz]
                    if result['blocked'] or math.dist(result['actual'], [expected[k] for k in 'xyz']) > .2:
                        raise RuntimeError((label, hz, result['actual'], expected))
                for shot in result['shots']:
                    name = f"{label}-{hz}-{shot['view']}.jpg"
                    (args.out/name).write_bytes(base64.b64decode(shot.pop('data')))
                if errors or reference is not None and reference != result['shots']:
                    raise RuntimeError((code, errors, 'camera mismatch'))
                reference = result['shots']
                print(json.dumps(dict(code=code, end=row['end'], way=row['way'], hz=hz, **result)), flush=True)


if __name__ == '__main__':
    main()
