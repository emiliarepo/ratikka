"""One inspectable, georeferenced gameplay view per block or selected stop."""
import argparse
import base64
import csv
from pathlib import Path

from browser import ROOT, OUT, chromium, serve

TAKE = """async ([key,station,height,side,back,fov,target])=>{
  const a=window.ratikka,s=a.stage,r=s.routes[key]
  a.loading=true
  if(!r)throw Error('Missing line '+key)
  const p=r.pose(station)
  const q=target??p
  const x=q.x-back*p.tx-side*p.tz,z=q.z-back*p.tz+side*p.tx,y=q.y+height
  const view={x,y,z,pitch:Math.atan2(q.y-y,Math.hypot(x-q.x,z-q.z)),yaw:Math.atan2(x-q.x,z-q.z),fov}
  await s.prepare({mode:'drive',key,time:14.25*3600,s:station,view:'exterior'})
  s.lens.fly(view)
  for(let i=0;i<5;i++)s.frame(1/60,{})
  if(s.gl.getError()||s.city.failed.size||a.game.key!==key)throw Error('Failed scene on '+key)
  const stop=r.stops.reduce((a,b)=>Math.abs(a.s-station)<Math.abs(b.s-station)?a:b)
  return [view,stop.name,[q.x,q.y,q.z],document.querySelector('#world').toDataURL('image/jpeg',.91).split(',')[1]]
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('keys', nargs='+')
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--out', type=Path, default=OUT/'corridors')
    parser.add_argument('--metres', type=int, default=215)
    parser.add_argument('--stops', action='store_true')
    parser.add_argument('--height', type=float, default=88)
    parser.add_argument('--side', type=float, default=29)
    parser.add_argument('--back', type=float, default=64)
    parser.add_argument('--fov', type=float, default=70)
    parser.add_argument('--width', type=int, default=1056)
    parser.add_argument('--at', type=float, nargs='+')
    parser.add_argument('--target', type=float, nargs=3, metavar=('X','Y','Z'))
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    target = dict(zip(('x','y','z'),args.target)) if args.target else None
    with serve(args.web.resolve()) as url, chromium() as client:
        page = client.new_page(viewport=dict(width=args.width, height=round(args.width*.625)))
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke', timeout=90000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors[:2]
        page.evaluate("""()=>{
          const a=ratikka
          Object.assign(a.settings,{quality:2,season:'summer',weather:'clouds',resolution:1,
            shadows:true,optics:true,reflections:true})
          a.stage.resize()
        }""")
        with (args.out/'views.csv').open('w',newline='') as out:
            rows=csv.writer(out)
            rows.writerow(['image','key','s','nearest stop','target x','target y','target z',
                           'eye x','eye y','eye z','pitch','yaw','vertical fov'])
            for key in args.keys:
                stops = page.evaluate('k=>ratikka.stage.routes[k].stops.map(s=>s.s)',key)
                stations = args.at or (stops if args.stops else [
                    *range(round(stops[0]),round(stops[-1])-5,args.metres),round(stops[-1])])
                for i,station in enumerate(stations):
                    name=f'{key}-{station:07.1f}.jpg'
                    view,stop,xyz,pixels=page.evaluate(TAKE,[key,station,args.height,args.side,
                                                             args.back,args.fov,target])
                    if errors:
                        raise RuntimeError(errors[:2])
                    (args.out/name).write_bytes(base64.b64decode(pixels))
                    rows.writerow([name,key,station,stop,*xyz,*view.values()])
                    out.flush()
                    print(key,i+1,len(stations),name,stop,flush=True)
        page.close()


if __name__=='__main__':
    main()
