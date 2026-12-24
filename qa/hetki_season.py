"""Repeatable player-height views of the seasonal encounters."""
import argparse
import base64

from browser import ROOT, OUT, chromium, hardware, serve
from graphics import install

TAKE = """async ([name,hz,side,view,phase])=>{
  const {stage:s,game:g,settings}=ratikka
  const {luxSites}=await import('/life/encounters/lux.js')
  const {jouluikkuna:w}=await import('/town/landmarks/stocka/index.js')
  const art=luxSites.find(a=>a.name===name)
  let key='12-0',hour=19,season='winter',point,target
  if(art){
    const {x,y,z,yaw}=art
    key=({tide:'12-0',bloom:'2-0',sails:'7-0',loom:'13-0',orbit:'2-0'})[name]
    const d=name==='bloom'?10:name==='sails'&&side<0?13:9
    point={x:x+d*Math.sin(yaw)+side*3*Math.cos(yaw),y,z:z+d*Math.cos(yaw)-side*3*Math.sin(yaw)}
    target={x,y:y+3.45,z}
  }else if(name==='window'||name==='ribbons'){
    key='2-1'
    const [x,y,z]=w.center
    point=name==='window'?{x:x+2*side,y:4.2,z:z-5.3}:{x:-202+side*7,y:5,z:103}
    target=name==='window'?{x,y:y-.25,z}:{x:-202,y:16,z:126}
  }else{
    const {street,onStage}=await import('/life/encounters/street.js')
    const scene=street.find(a=>a.cast[0][0]===name)
    const d=s.paths.platforms.find(k=>k.code===scene.code)
    key=name==='midway'?'8-0':name==='bargain'?'1T-0':d.track
    if(view!=='walk'&&side<0)key=key.slice(0,-1)+(key.endsWith('0')?'1':'0')
    season=scene.season??'summer'
    hour=12
    while(!onStage(d.code,key,hour)&&hour<21.5)hour+=.5
    if(!onStage(d.code,key,hour))throw Error('Quiet arrival '+name)
    const route=s.routes[d.track],at=d.s+scene.along
    point=route.pose(at+side*3.1,d.side*2.1)
    target=route.pose(at,d.side*(1.35+Math.min(3.18,d.width-.55)))
    target.y+=1.46
  }
  point.bearing=Math.atan2(target.x-point.x,point.z-target.z)
  point.pitch=Math.atan2(target.y-point.y-1.6,Math.hypot(target.x-point.x,target.z-point.z))
  settings.season=season
  const time=hour*3600+phase
  if(view==='walk')await s.prepare({mode:'walk',key,point,time})
  else{
    if(side<0&&(art||name==='window'||name==='ribbons'))key=key.slice(0,-1)+(key.endsWith('0')?'1':'0')
    const r=s.routes[key]
    let best=Infinity,at=0
    for(let i=0;i<r.length;i+=1){
      const p=r.pose(i),d=Math.hypot(p.x-target.x,p.z-target.z)
      if(d<best){best=d;at=i}
    }
    const long=key.startsWith('15-')||key.startsWith('12-')||key.startsWith('13-')||key.startsWith('11-')
    const seat=long?(side>0?11:8):(side>0?8:6)
    const offset=view==='cab'?(key.startsWith('15-')?31:26):long?13:name==='window'?5:10
    await s.prepare({mode:'drive',key,s:Math.max(0,at-offset),time,view,seat,stock:key.startsWith('15-')?'x54':'valmet'})
    if(g.view!==view)throw Error('Wrong view')
    Object.assign(g.train,{speed:3.5,holding:false})
    if(view==='saloon'){
      const {x,y,z}=s.camera.position,dx=target.x-x,dz=target.z-z
      s.lens.yaw=Math.atan2(-dx,-dz)-Math.atan2(-s.forward.x,-s.forward.z)
      s.lens.pitch=Math.atan2(target.y-y,Math.hypot(dx,dz))-Math.asin(s.forward.y)
    }
  }
  const start=s.camera.position.clone()
  for(let i=0;i<hz/3;i++)s.frame(1/hz,{})
  if(view!=='walk'&&start.distanceTo(s.camera.position)<.2)throw Error('Stationary tram '+name)
  const eye=s.camera.position
  const pixels=s.display.domElement.toDataURL().split(',')[1]
  const meshes=s.hetki.group.children.filter(m=>m.visible)
  const a=graphics.pixels(s.display)
  s.hetki.group.visible=false
  s.display.beginFrame()
  s.optics.render(s.ctx,settings.quality)
  s.hetki.group.visible=true
  const b=graphics.pixels(s.display)
  let changed=0
  for(let i=0;i<a.length;i+=4)
    if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>30)changed++
  if(s.gl.getError()||s.city.failed.size)throw Error('Broken picture '+name)
  return {pixels,changed,key,hour,eye:eye.toArray().map(n=>n.toFixed(1)),parts:meshes.map(m=>m.count)}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--phase', type=float, default=2.25, help='Seconds into the selected arrival')
    parser.add_argument('--hz', type=int, choices=[15, 60], default=15)
    parser.add_argument('--side', type=int, choices=[-1, 1], default=1)
    parser.add_argument('--quality', type=int, choices=[0, 2], default=0)
    parser.add_argument('--view', choices=['walk', 'cab', 'saloon'], default='walk')
    args = parser.parse_args()
    out = OUT/'season'/f'{args.view}-q{args.quality}-{args.hz}-{args.side}'
    if args.phase != 2.25:
        out = out / f'phase-{args.phase}'
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as client:
        page = client.new_page(viewport=dict(width=800, height=450),
                               is_mobile=not args.quality, has_touch=not args.quality)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        install(page)
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke', timeout=80000)
        smoke = page.evaluate('window.__ratikkaSmoke')
        assert smoke.startswith('PASS'), (smoke, errors)
        print(hardware(page), flush=True)
        page.evaluate("""quality=>{
          ratikka.loading=true
          Object.assign(ratikka.settings,{quality,weather:'clear',
            shadows:!!quality,optics:!!quality,reflections:!!quality})
        }""", args.quality)
        names = page.evaluate("""async()=>['window','ribbons',
          ...(await import('/life/encounters/lux.js')).luxSites.map(a=>a.name),
          ...(await import('/life/encounters/street.js')).street
            .filter(a=>ratikka.stage.paths.platforms.some(p=>p.code===a.code)).map(a=>a.cast[0][0])]""")
        hidden, missing = [], []
        for name in args.names or names:
            # A street performer stays away while somebody walks past the spot. Look again a little later.
            for later in 0, 5, 10:
                shot = page.evaluate(TAKE, [name, args.hz, args.side, args.view, args.phase+later])
                if shot['parts']:
                    break
            else:
                missing.append(name)
            (out/(name+'.png')).write_bytes(base64.b64decode(shot.pop('pixels')))
            print(name, shot, flush=True)
            if shot['changed'] <= 50:
                hidden.append(name)
        assert not missing, ('nobody there', missing)
        assert not hidden, ('hidden by scenery or vehicle', hidden)
        assert not errors, errors[:5]


if __name__ == '__main__':
    main()
