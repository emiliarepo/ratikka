"""Small fixed-step gameplay checks against the staged city and real WebGL renderer."""
from pathlib import Path
import base64
import sys
from browser import ROOT, serve, chromium, hardware

WEB = Path(sys.argv[1]).resolve() if len(sys.argv)>1 else ROOT/'web'
OUT = ROOT/'.local/neighbours/captures'
OUT.mkdir(exist_ok=True, parents=True)

MOTION = """async ([key,hz,mode])=>{
  const s=ratikka.stage, g=s.game, r=s.routes[key], dt=1/hz
  const stop=r.stops.findIndex(v=>v.name===(key==='12-0'?'Kaisaniemenkatu':'Kaisaniemenpuisto'))
  if(stop<0)throw Error('Missing stop')
  await s.prepare({mode,key,index:stop,time:30600,view:mode==='walk'?'follow':'cab'})
  if(g.walking)g.walker.bearing=r.pose(r.stops[stop].s+4.1).bearing+Math.PI
  const start=g.walking?g.meters:g.train.s
  if(!g.walking){g.train.speed=7;g.train.holding=false}
  const seen=new Set(),moving=new Set(),losses=[],carIds=new Set()
  let prev=new Map(),biggest=0
  for(let i=0;i<2*hz;i++){
    s.frame(dt,{power:.32,forward:1})
    const rows=[...s.life.people,...s.life.cars]
    const map=new Map(rows.map(a=>[a.id,a]))
    if(map.size!==rows.length)throw Error('Duplicate actor')
    if(g.walking&&!map.has(98231))throw Error('No avatar')
    for(const a of rows){
      if(!Number.isFinite(a.x+a.y+a.z+a.yaw))throw Error('Invalid pose')
      if(a.type){
        carIds.add(a.id)
        const surface=s.city.ground.surface(a.x,a.z,a.y)
        if(surface.blocked||surface.kind==='platform')throw Error('Invalid road position')
      }
      seen.add(a.id)
      const before=prev.get(a.id)
      if(before){
        const d=Math.hypot(a.x-before.x,a.z-before.z)
        biggest=Math.max(biggest,d)
        if(d>dt*14+.01)throw Error('Position jump '+a.id)
        if(d>.15*dt)moving.add(a.id)
      }
    }
    for(const a of prev.values()){
      const p=s.camera.position,v=s.forward,x=a.x-p.x,z=a.z-p.z,d=Math.hypot(x,z)
      if(!map.has(a.id)&&d<30&&x*v.x+z*v.z>.8*d&&d>2)losses.push([i,a.id,Math.round(d)])
    }
    prev=map
    if(i%8===0)await new Promise(requestAnimationFrame)
  }
  s.gl.finish()
  return {key,hz,mode,distance:(g.walking?g.meters:g.train.s)-start,actors:seen.size,
    moving:moving.size,cars:carIds.size,losses,biggest,scheduled:g.traffic.length}
}"""

BOARD = """async key=>{
  const s=ratikka.stage,g=s.game,r=s.routes[key]
  const index=r.stops.findIndex(v=>v.name===(key==='12-0'?'Kaisaniemenkatu':'Kaisaniemenpuisto'))
  await s.prepare({mode:'drive',key,index,time:31000})
  const d=r.stops[index],p=r.pose(d.s-19,d.side*2.7),q=r.pose(d.s+4,d.side*2.3)
  s.lens.free={x:p.x,y:p.y+2.35,z:p.z,yaw:Math.atan2(p.x-q.x,p.z-q.z),pitch:-.11,fov:64}
  s.frame(0,{})
  const queue=new Set(s.life.people.filter(a=>a.id>=510000&&a.id<520000).map(a=>a.id))
  g.train.toggleDoors()
  let opening
  for(let i=0;i<120;i++){
    g.advance(1/15,{})
    if(i%10===0)s.frame(0,{})
    else s.life.update(g,s.ctx,s.camera,s.forward)
    if(i===40)opening=s.display.domElement.toDataURL().split(',')[1]
  }
  s.frame(0,{})
  const boarded=s.life.people.filter(a=>a.aboard&&queue.has(a.id))
  const ids=new Set(boarded.map(a=>a.id))
  g.train.toggleDoors()
  for(let i=0;i<75;i++){
    g.advance(1/15,{power:1})
    if(i%10===0)s.frame(0,{})
    else s.life.update(g,s.ctx,s.camera,s.forward)
  }
  s.frame(0,{})
  const carried=s.life.people.filter(a=>a.aboard&&ids.has(a.id))
  const distance=g.train.s-d.s
  for(const a of carried){
    const p=boarded.find(b=>b.id===a.id)
    if(Math.abs(Math.hypot(a.x-p.x,a.z-p.z)-distance)>.35)throw Error('Detached rider')
  }
  return {key,opening,waiting:queue.size,transferred:boarded.length,carried:carried.length,distance}
}"""

with serve(WEB) as server, chromium() as browser:
    page=browser.new_page(viewport=dict(width=1080,height=608))
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto(server+'/?qa',timeout=120000)
    page.wait_for_function('window.__ratikkaSmoke',timeout=120000)
    print(hardware(page),flush=True)
    assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
    page.evaluate("""()=>{ratikka.loading=true
      document.querySelectorAll('body>*:not(canvas)').forEach(e=>{
        if(!e.contains(document.querySelector('canvas')))e.style.display='none'
      })}""")
    results=[]
    for key in ('12-0','12-1'):
        for mode in ('drive','walk'):
            for hz in (15,60):
                row=page.evaluate(MOTION,[key,hz,mode])
                results.append(row)
                print(row,flush=True)
                if hz==60:
                    page.locator('#world').screenshot(path=OUT/f'{key}-{mode}.png')
        row=page.evaluate(BOARD,key)
        (OUT/f'{key}-open.png').write_bytes(base64.b64decode(row.pop('opening')))
        print(row,flush=True)
        page.locator('#world').screenshot(path=OUT/f'{key}-board.png')
        assert row['transferred']>=2 and row['carried']==row['transferred'] and row['distance']>1,row
    assert not errors,errors
    for row in results:
        assert row['distance']>1 and row['moving'] and row['scheduled'] and not row['losses'],row
