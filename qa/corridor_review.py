"""Check packed geometry, then render the same client cameras at two frame steps."""
import argparse
import base64
import json
import math
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

from PIL import Image, ImageDraw

from browser import ROOT, OUT, chromium, serve


CAPTURE = """async ({key,site,hz})=>{
  const a=window.ratikka,s=a.stage,g=a.game,r=s.routes[key],ground=s.city.ground
  a.loading=true
  Object.assign(a.settings,{quality:0,season:'summer',weather:'clear',resolution:1,
    shadows:false,optics:false,reflections:false,reduced:true})
  s.resize()
  await s.prepare({mode:'drive',view:'cab',time:43200,key,s:site.s})
  if(Math.abs(g.train.s-site.s)>.01)throw Error('Station outside playable route '+site.s)
  if(site.code && (g.train.doorSide!==site.side || r.stops[g.train.stop]?.code!==site.code))
    throw Error('Wrong door side or stop '+site.code)
  for(let i=0;i<hz/5;i++)s.frame(1/hz,{})
  const p=r.pose(site.s),side=site.side??1,shots=[]
  function save(view,surface){
    s.frame(0,{})
    const data=s.display.domElement.toDataURL('image/jpeg',.87).split(',')[1]
    if(!data||s.gl.getError()||s.city.failed.size)throw Error('Failed scene '+key+' '+site.s)
    shots.push({view,data,surface,eye:s.camera.position.toArray(),aim:s.forward.toArray(),fov:s.camera.fov})
  }
  save('cab')
  g.seat=g.interior.seats.findIndex(t=>t.x*side>.7&&t.facing===1)
  if(g.seat<0)throw Error('No window seat')
  g.view='saloon'
  save('window')
  function outside(view,distances,ahead){
    let eye,rank=Infinity
    for(const sign of [side,-side])for(const d of distances){
      const q=r.pose(site.s,d*sign),v=ground.surface(q.x,q.z,p.y)
      if(v.blocked||Math.abs(v.y-p.y)>=2||v.kind==='track')continue
      const cost=['walk','pavement','granite','gravel','cycle','platform'].includes(v.kind)?0:1
      if(cost<rank){eye=v;rank=cost}
    }
    const landing=site.landings?.[Math.floor(site.landings.length/2)]
    if(view==='walk'&&landing)eye=ground.surface(landing.x,landing.z,landing.y)
    const q=eye??r.pose(site.s,side*distances[0])
    const offset=(q.z-p.z)*p.tx-(q.x-p.x)*p.tz
    const target=r.pose(site.s+ahead,view==='walk'?offset:0)
    s.lens.free={x:q.x,y:q.y+1.65,z:q.z,yaw:Math.atan2(q.x-target.x,q.z-target.z),pitch:-.11,fov:66}
    save(view,eye&&!eye.blocked?eye.kind:'unverified')
  }
  outside('walk',[2.2,3,4,5,6,7,8,9,10,11,12],14)
  outside('street',[14,12,10,9,8,7,6,5,4],4)
  return {x:p.x,z:p.z,seat:g.seat,shots}
}"""


def compare_inventory(row, inventory):
    """Match by route distance because rail ways and deck outlines have different IDs."""
    unmatched = []
    actual = row['sections'][:]
    for span in inventory[row['key']]:
        kind = span['kind']
        prefix = {'bridge': 'deck-', 'tunnel': 'under-', 'underpass': 'under-', 'lower': 'deck-'}[kind]
        a, b = span['start'], span['end']
        if not (0 <= a < b and math.isfinite(b)):
            raise ValueError(f'Invalid crossing {span}')
        hits = [item for item in actual if item['id'].startswith(prefix)
                and item['start'] < b and item['end'] > a]
        if not hits:
            label = prefix + 'expected-' + span['ways'][0]
            row['sections'].append(dict(id=label, start=a, end=b))
            # The source inventory includes deep lower paths with intact street level.
            if kind != 'lower':
                unmatched.append(span)
    row['unmatched'] = unmatched
    row['ok'] = row['ok'] and not unmatched


def sites(row, codes, sections, feature):
    for stop in row['stops']:
        if not feature and (not codes or stop['code'] in codes or stop['published'] in codes):
            yield dict(stop, label=stop['published'])
    count = 0
    for i, span in enumerate(row['sections']):
        if feature and feature != span['id']:
            continue
        if sections is not None and count >= sections:
            break
        a, b = span['start'], span['end']
        count += 1
        positions = [(a+b)/2]
        if span['id'].startswith(('under-', 'deck-')):
            positions = [a-20, a, (a+b)/2, b, b+20]
        for j, s in enumerate(positions):
            yield dict(s=max(row['first'], min(s, row['last'])), label=f"{i}-{span['id']}-{j}")


def sheet(out, rows, index):
    image = Image.new('RGB', (4*256, len(rows)*166), '#17252c')
    draw = ImageDraw.Draw(image)
    for y, row in enumerate(rows):
        for x, shot in enumerate(row['shots']):
            with Image.open(out/shot['file']) as frame:
                image.paste(frame.resize((256, 144)), (x*256, y*166))
            draw.text((x*256+4, y*166+146), shot['view']+'  '+row['tag'], fill='white')
    image.save(out/f'overview-{index:03}.jpg', quality=86)


def capture(args, jobs):
    out = args.out
    errors = []
    with TemporaryDirectory() as temp, chromium() as client:
        for path in (ROOT/'web').iterdir():
            if path.name != 'city':
                (Path(temp)/path.name).symlink_to(path)
        (Path(temp)/'city').symlink_to(args.city.resolve())
        with serve(temp) as url, (out/'frames.jsonl').open('w') as log:
            page = client.new_page(viewport=dict(width=800, height=450))
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(url+'/?qa', timeout=120000)
            page.wait_for_function('window.__ratikkaSmoke', timeout=120000)
            smoke = page.evaluate('window.__ratikkaSmoke')
            if not smoke.startswith('PASS'):
                raise RuntimeError(smoke)
            rows = []
            for i, (key, site) in enumerate(jobs):
                reference = None
                for hz in args.hz:
                    row = page.evaluate(CAPTURE, dict(key=key, site=site, hz=hz))
                    cameras = [(v['view'], v['eye'], v['aim'], v['fov']) for v in row['shots']]
                    if reference is not None and cameras != reference:
                        raise RuntimeError(f"Unmatched cameras at {key} {site['label']}")
                    reference = cameras
                    if errors:
                        raise RuntimeError(errors)
                    tag = f"{key}-{site['label']}-{hz}Hz"
                    row.update(tag=tag, key=key, hz=hz, site=site)
                    stem = re.sub(r'[^A-Za-z0-9_-]', '_', tag)
                    for shot in row['shots']:
                        if shot.get('surface') == 'unverified':
                            print('No walkable camera surface', tag, shot['view'], flush=True)
                        name = f"{i:04}-{stem}-x{row['x']:.1f}-z{row['z']:.1f}-{shot['view']}.jpg"
                        (out/name).write_bytes(base64.b64decode(shot.pop('data')))
                        shot['file'] = name
                    print(json.dumps(row), file=log, flush=True)
                    print(tag, flush=True)
                    rows.append(row)
                    if len(rows) == 8:
                        sheet(out, rows, i*len(args.hz)//8)
                        rows.clear()
            if rows:
                sheet(out, rows, len(jobs)*len(args.hz)//8)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--city', type=Path, default=ROOT/'web/city')
    parser.add_argument('--keys', nargs='+', default=['15-0', '15-1'])
    parser.add_argument('--inventory', type=Path, help='JSON from python -m qa.jokeri_grade')
    parser.add_argument('--out', type=Path, default=OUT/'corridor')
    parser.add_argument('--headless-only', action='store_true')
    selection = parser.add_mutually_exclusive_group()
    selection.add_argument('--codes', nargs='+')
    selection.add_argument('--feature', help='only render spans with this geometry.json section ID')
    parser.add_argument('--sections', type=int, help='maximum difficult spans per direction')
    parser.add_argument('--limit', type=int, help='maximum camera sites per direction')
    parser.add_argument('--hz', type=int, choices=[15, 60], nargs='+', default=[15, 60])
    args = parser.parse_args()
    if len(set(args.hz)) != len(args.hz):
        parser.error('duplicate frame rates')
    if (args.limit is not None and args.limit < 1) or (args.sections is not None and args.sections < 0):
        parser.error('limit must be positive and sections nonnegative')
    args.out.mkdir(exist_ok=True, parents=True)
    proc = subprocess.run(['node', ROOT/'qa/corridor_review.mjs', args.city, *args.keys], stdout=subprocess.PIPE)
    if not proc.stdout:
        raise SystemExit(proc.returncode or 1)
    report = json.loads(proc.stdout)
    if args.inventory:
        inventory = json.loads(args.inventory.read_text())['crossings']
        for row in report:
            compare_inventory(row, inventory)
    (args.out/'geometry.json').write_text(json.dumps(report, indent=2))
    jobs = []
    for row in report:
        print(row['key'], len(row['stops']), 'stops,', len(row['sections']), 'sections,',
              len(row['failures']), 'clearance findings, missing spans', row['missing'],
              'unmatched', len(row.get('unmatched', [])), 'failed stops',
              [p['code'] for p in row['stops'] if not p['ok']], flush=True)
        jobs.extend((row['key'], p) for p in list(sites(row, args.codes, args.sections, args.feature))[:args.limit])
    if args.codes and not args.headless_only:
        absent = set(args.codes) - {s[k] for row in report for s in row['stops'] for k in ('published', 'code')}
        if absent:
            parser.error(f'unknown stop codes {sorted(absent)}')
    if not args.headless_only:
        if not jobs:
            parser.error('no matching camera sites')
        capture(args, jobs)
    raise SystemExit(proc.returncode or int(any(not row['ok'] for row in report)))


if __name__ == '__main__':
    main()
