"""Repeatable in-game line 13 encounter views, in the local captures directory."""
from moments import INIT
from browser import ROOT, OUT, serve, chromium, hardware

VIEW = """async ([code,at,view])=>{
  const {stage:s,game:g}=ratikka
  const d=s.paths.platforms.find(k=>k.code===code),r=s.routes[d.track]
  const season=view==='snow'?'winter':'summer'
  ratikka.settings.season=season
  await s.prepare({mode:'drive',key:d.track,s:d.s+at-29,time:43200})
  const spot=r.pose(d.s+at,1.35+d.width-.7)
  const hit=s.city.ground.surface(spot.x,spot.z,spot.y+.27)
  if(!s.hetki.group.visible)throw Error(JSON.stringify([code,hit.kind,hit.source,hit.y,spot,s.life.people.filter(a=>Math.hypot(a.x-spot.x,a.z-spot.z)<1).length]))
  const p=r.pose(d.s+at,1.35+d.width-.85)
  const eye=r.pose(d.s+at-(view==='approach'?14:2.55),view==='approach'?0:1.04)
  eye.y+=1.88
  const x=p.x-eye.x,z=p.z-eye.z
  if(view!=='cab')s.lens.fly({...eye,yaw:Math.atan2(-x,-z),pitch:Math.atan2(p.y+1.33-eye.y,Math.hypot(x,z)),
    fov:view==='approach'?52:43})
  const pose=()=>s.hetki.group.children.filter(m=>m.visible).flatMap(m=>Array.from(m.instanceMatrix.array.subarray(0,m.count*16)))
  s.frame(0,{})
  const before=pose()
  for(let i=0;i<8;i++){g.advance(1/15,{});s.frame(1/15,{})}
  const after=pose()
  if(!after.length||!after.every(Number.isFinite)||!after.some((x,i)=>Math.abs(x-before[i])>.015))
    throw Error('Missing motion '+code)
  return [code,view,after.length/16,s.hetki.group.children.filter(m=>m.visible).length]
}"""

def main():
    directory = OUT/'sattuma'
    directory.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as client:
        page=client.new_page(viewport=dict(width=1280,height=800))
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke',timeout=80000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
        print(hardware(page))
        page.evaluate(INIT)
        for code,at in [('H0853',-26),('H0618',-33),('H0664',-24)]:
            for view in ['near','approach','cab']+(['snow'] if code=='H0853' else []):
                print(page.evaluate(VIEW,[code,at,view]),flush=True)
                page.locator('#world').screenshot(path=directory/f'{code}-{view}.png')
        assert page.evaluate('!ratikka.stage.gl.getError() && !ratikka.stage.city.failed.size')
        assert not errors,errors[:5]

if __name__=='__main__':
    main()
