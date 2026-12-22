"""Moving Valmet and pavement views of the three encounters on 2 and 3."""
import argparse
import base64

from browser import ROOT, OUT, chromium, hardware, serve

# Physical stop, direction, camera, initial tram centre relative to this
# direction's stop (or walking offset from the cast), actual Valmet seat index.
SHOTS = {
    'port-cab3': ('H0435', '3-1', 'cab', -31, 0),
    'port-cab2': ('H0435', '2-1', 'cab', -15, 0),
    'port-in3': ('H0435', '3-1', 'saloon', -20, 8),
    'port-in2': ('H0435', '2-1', 'saloon', -3, 6),
    'port-out2': ('H0435', '2-0', 'saloon', 0, 48),
    'port-out3': ('H0435', '3-0', 'saloon', 0, 6),
    'port-walk': ('H0435', '2-0', 'walk', -3.1, 0),
    'port-return': ('H0435', '2-0', 'walk', 3.1, 0),
    'lamp-cab0': ('H0255', '3-0', 'cab', -42, 0),
    'lamp-cab1': ('H0255', '3-1', 'cab', -24, 0),
    'lamp-seat0': ('H0255', '3-0', 'saloon', -30, 8),
    'lamp-seat1': ('H0255', '3-1', 'saloon', -10, 6),
    'lamp-walk': ('H0255', '3-0', 'walk', -3.2, 0),
    'lamp-return': ('H0255', '3-0', 'walk', 3.2, 0),
    'show-cab': ('H0614', '2-0', 'cab', -16, 0),
    'show-in': ('H0614', '2-0', 'saloon', -3, 8),
    'show-out': ('H0614', '2-1', 'saloon', 0, 17),
    'show-walk': ('H0614', '2-0', 'walk', -3.1, 0),
    'show-return': ('H0614', '2-0', 'walk', 3.1, 0),
}

TAKE = """async ([code,key,view,at,seat,hour=12,hz=15,phase=0])=>{
  const {stage:s,game:g,settings}=ratikka, {southern}=await import('/life/encounters/sattuma.js')
  const d=s.paths.platforms.find(k=>k.code===code), r=s.routes[d.track], route=s.routes[key]
  const along=code==='H0232'?(await import('/life/encounters/kamppi.js')).simonkatu.along:southern.find(k=>k.code===code).along
  const p=r.pose(d.s+along,code==='H0435'?5.4:3.85)
  const stop=route.stops.find(k=>k.name===d.name)
  const walk=view==='walk', time=hour*3600+phase
  if(walk){
    const point=r.pose(d.s+along+at,2.1)
    point.bearing=Math.atan2(p.x-point.x,point.z-p.z)
    point.pitch=Math.atan2(-.5,Math.hypot(p.x-point.x,p.z-point.z))
    await s.prepare({mode:'walk',key,point,time})
    if(Math.hypot(g.walker.x-point.x,g.walker.z-point.z)>.1)throw Error('Blocked walk')
  }else{
    await s.prepare({mode:'drive',key,s:stop.s+at,time,view,seat,stock:'valmet'})
    if(g.stock!=='valmet'||g.view!==view)throw Error('Wrong tram or camera')
    Object.assign(g.train,{speed:at===0?1.7:3.5,holding:false})
    if(view==='saloon'){
      // Turn the seated rider's head towards the pavement, keeping the real
      // eye position, window pillars, saloon, traffic and boarding crowds.
      const {x,y,z}=s.camera.position
      const dx=p.x-x,dz=p.z-z
      s.lens.yaw=Math.atan2(-dx,-dz)-Math.atan2(-s.forward.x,-s.forward.z)
      s.lens.pitch=Math.atan2(p.y+1.24-y,Math.hypot(dx,dz))-Math.asin(s.forward.y)
    }
  }
  const pose=()=>s.hetki.group.children.filter(m=>m.visible).flatMap(m=>Array.from(m.instanceMatrix.array.subarray(0,m.count*16)))
  const before=pose(),start=s.camera.position.clone()
  for(let i=0;i<8*hz/15;i++)s.frame(1/hz,walk?{forward:1}:{})
  const after=pose(), travel=s.camera.position.distanceTo(start)
  if(travel<.5||!after.length||!after.every(Number.isFinite)||!after.some((x,i)=>Math.abs(x-before[i])>.015))
    throw Error('Missing movement '+JSON.stringify([code,key,view,travel,before.length,after.length]))
  const pixels=s.display.domElement.toDataURL().split(',')[1]
  // Count actual pixels surviving occlusion, with a second identical render
  // omitting only the encounter. Save the first, unmodified game frame.
  const gl=s.gl, w=gl.drawingBufferWidth, h=gl.drawingBufferHeight
  const read=()=>{
    const buf=new Uint8Array(w*h*4)
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,buf)
    return buf
  }
  const a=read()
  s.hetki.group.visible=false
  s.optics.render(s.ctx,settings.quality)
  s.hetki.group.visible=true
  const b=read()
  let changed=0
  for(let i=0;i<a.length;i+=4)
    if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>30)changed++
  if(gl.getError()||s.city.failed.size||g.key!==key)throw Error('Render failed')
  if(changed<100)throw Error('Encounter hidden '+[code,key,view,changed])
  return {pixels,changed,travel:travel.toFixed(2),parts:after.length/16,
    batches:s.hetki.group.children.filter(m=>m.visible).length}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--desktop', action='store_true')
    args = parser.parse_args()
    mobile = not args.desktop
    out = OUT/'hetki'/('mobile' if mobile else 'desktop')
    out.mkdir(exist_ok=True, parents=True)
    view = dict(width=844, height=390) if mobile else dict(width=1280, height=800)
    with serve(ROOT/'web') as url, chromium() as client:
        page = client.new_page(viewport=view, is_mobile=mobile, has_touch=mobile)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke', timeout=80000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
        print(hardware(page), flush=True)
        quality = page.evaluate("""() => {
          ratikka.loading=true
          ratikka.settings.weather='clear'
          return ratikka.settings.quality
        }""")
        assert quality == (0 if mobile else 1)
        for name in args.names or SHOTS:
            shot = page.evaluate(TAKE, SHOTS[name])
            (out/(name+'.png')).write_bytes(base64.b64decode(shot.pop('pixels')))
            print(name, shot, flush=True)
        assert not errors, errors[:5]


if __name__ == '__main__':
    main()
