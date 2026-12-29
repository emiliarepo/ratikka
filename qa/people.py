"""Look at the people of the game: in a tram, in an I train, at a busy stop.

.venv/bin/python -m qa.people STAGE --out DIR [--web WEB] [names...]
Every camera follows from the timetable and the ids of people, so an older build
gives matching pictures. The city loads once and each view takes a few seconds.
"""
import argparse
import base64
import json
from pathlib import Path

from qa.immersion import graphics_step, open_game
from qa.regional_selector import ROOT, chromium, pinned_city


def ride(key, at, hour, season='summer', view='saloon', look=(0, 0), seat=3):
    return dict(key=key, at=at, hour=hour, season=season, view=view, look=look, seat=seat)


VIEWS = {
    'tram-day': ride('12-0', 1500, 13),
    'tram-aisle': ride('12-0', 1500, 13, view='aisle'),
    'tram-night': ride('12-0', 1500, 23, 'winter'),
    'train-day': ride('I-0', 9000, 13),
    'train-aisle': ride('I-0', 9000, 13, view='aisle'),
    'train-night': ride('I-0', 9000, 23, 'winter'),
    'tram-facing': dict(key='12-0', at=1500, hour=13, season='summer', facing=3),
    'tram-facing-winter': dict(key='12-0', at=1500, hour=23, season='winter', facing=3),
    'train-facing': dict(key='I-0', at=9000, hour=13, season='autumn', facing=1),
    'train-facing-winter': dict(key='I-0', at=9000, hour=17, season='winter', facing=2),
    'stop-day': dict(key='12-0', at=245, hour=16.5, season='summer', crowd=True),
    'stop-autumn': dict(key='12-0', at=245, hour=16.5, season='autumn', crowd=True),
    'stop-night': dict(key='12-0', at=245, hour=21.5, season='winter', crowd=True),
}

TAKE = """async ([v,quality])=>{
  const a=window.player,s=a.stage,g=a.game
  a.loading=true;a.playing=false
  Object.assign(a.settings,{live:false,quality,season:v.season,weather:'clear',resolution:1,shadows:true,optics:true,reflections:true,reduced:true})
  s.resize()
  s.lens.land?.()
  await s.prepare({mode:'drive',key:v.key,time:v.hour*3600,s:v.at,view:v.crowd?'exterior':v.facing?'aisle':v.view})
  if(!v.crowd&&v.seat!==undefined)g.seat=v.seat
  const run=n=>{for(let i=0;i<n;i++)s.frame(1/30,{})}
  run(8)
  let seen=0
  if(v.crowd){
    const near=s.neighbours??Object.values(s).find(o=>o&&o.waiting&&o.life&&o.people)
    const all=near.people.filter(p=>!p.aboard&&p.pose!=='cycle')
    const crowd=p=>all.filter(q=>Math.hypot(q.x-p.x,q.z-p.z)<5&&Math.abs(q.y-p.y)<2)
    const best=all.map(p=>({p,n:crowd(p).length})).sort((a,b)=>b.n-a.n||a.p.id-b.p.id)[0]
    seen=best.n
    const {x,y,z}=best.p
    // The side of the group with the clearest ground.
    let eye,free=-1
    for(let i=0;i<16;i++){
      const t=i*Math.PI/8,p=[x+4.6*Math.cos(t),z+4.6*Math.sin(t)],q=s.city.ground.surface(p[0],p[1],y+.5)
      if(q.blocked||Math.abs(q.y-y)>.5)continue
      const gap=Math.min(...all.map(o=>Math.hypot(o.x-p[0],o.z-p[1])))
      if(gap>free+.01){free=gap;eye=p}
    }
    const [u,w]=eye,d=Math.hypot(x-u,z-w)
    s.lens.fly({x:u,y:y+1.62,z:w,pitch:Math.atan2(-.55,d),yaw:Math.atan2(u-x,w-z),fov:58})
    run(40)
  }
  if(v.facing){
    const fleet=s.fleet??Object.values(s).find(o=>o&&o.passengers&&o.carriages)
    const all=[...fleet.passengers],ahead=(p,q)=>{
      const fx=-Math.sin(p.yaw),fz=-Math.cos(p.yaw),dx=q.x-p.x,dz=q.z-p.z,far=dx*fx+dz*fz,side=dz*fx-dx*fz
      return {far,side}
    }
    // Somebody with many others behind and beside them, and nobody right in front.
    const score=p=>all.filter(q=>q!==p&&ahead(p,q).far<.4&&ahead(p,q).far>-3.5&&Math.abs(q.yaw-p.yaw)<.5).length
      -4*all.filter(q=>{const {far,side}=ahead(p,q);return far>.4&&far<1.9&&Math.abs(side)<.6}).length
    const p=all.map(p=>({p,n:score(p)})).sort((a,b)=>b.n-a.n||a.p.id-b.p.id)[v.facing-1].p
    const fx=-Math.sin(p.yaw),fz=-Math.cos(p.yaw),x=p.x+fx*1.35-fz*.25,z=p.z+fz*1.35+fx*.25,y=p.y+1.42
    seen=all.length
    s.lens.fly({x,y,z,pitch:-.26,yaw:Math.atan2(x-p.x,z-p.z),fov:66})
    // One body gets its closer shape in each update.
    run(40)
  }
  // The street around a new eye fades in over more than half a second of real time.
  for(let i=0;i<400&&(i<4||s.city.changingStreets);i++){
    s.frame(1e-3,{})
    await new Promise(requestAnimationFrame)
  }
  const {render:drawn}=s.display.info,{triangles}=drawn
  if(s.gl.getError()||s.city.failed.size)throw Error('Failed scene')
  return {calls:drawn.drawCalls??drawn.calls,triangles,seen,pixels:s.display.domElement.toDataURL('image/png').split(',')[1]}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--out', type=Path, default=ROOT/'.local/people/after')
    parser.add_argument('--quality', type=int, default=2)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    errors = []
    with pinned_city(args.stage, args.web) as url, chromium() as browser:
        page = open_game(browser, url, errors, 1280, level=graphics_step(args.quality))
        for name in args.names or VIEWS:
            data = page.evaluate(TAKE, [VIEWS[name], args.quality])
            (args.out/f'{name}.png').write_bytes(base64.b64decode(data.pop('pixels')))
            print(name, json.dumps(data), flush=True)
    assert not errors, errors[:5]


if __name__ == '__main__':
    main()
