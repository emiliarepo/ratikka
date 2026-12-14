"""Line 3 at Karhupuisto. Run against the normal client with the four patched RC tiles."""
import argparse
import base64

from browser import ROOT, OUT, chromium, hardware, serve

# Direction, view, offset from the matching stop or walking x, seat or walking z,
# local x/y/z target. Normal cab cameras have no override.
SHOTS = {
    'meilahti-cab': ('3-1', 'cab', -52, 0),
    'meilahti-window': ('3-1', 'saloon', -26, 6, 355, 22.9, -1566),
    'meilahti-stop': ('3-1', 'saloon', 0, 6, 366, 22.9, -1565),
    'meilahti-square': ('3-1', 'saloon', 15, 6, 378, 22.5, -1542),
    'south-cab': ('3-0', 'cab', -42, 0),
    'south-window': ('3-0', 'saloon', -32, 8, 377, 22.8, -1548),
    'south-stop': ('3-0', 'saloon', 0, 8, 359, 22.8, -1567),
    'bear': ('3-1', 'walk', 340.1, -1571.7, 344, 23.68, -1575.1),
    'flowers': ('3-1', 'walk', 366.7, -1559.8, 359, 22.85, -1571),
    'square': ('3-0', 'walk', 368.3, -1549.6, 381.4, 22.85, -1548.8),
    'kiosks': ('3-0', 'walk', 374.5, -1578.5, 381.1, 24.2, -1585.5),
    'overview': ('3-1', 'bird', 392, -1514, 358, 21, -1561),
}

TAKE = """async ([key,view,at,seat,u,h,v])=>{
  const {stage:s,game:g,settings}=ratikka,time=13*3600
  const walk=view==='walk',bird=view==='bird'
  const fps=settings.quality===0?15:60
  if(walk||bird){
    const x=bird?374.5:at,z=bird?-1581.5:seat
    if(!s.city.ground.tiles.has(Math.floor(x/192)+'_'+Math.floor(z/192)))
      await s.city.prepare({x,z,tx:0,tz:-1})
    const base=s.city.ground.surface(x,z)
    const point={x,z,bearing:Math.atan2(u-x,z-v),pitch:Math.atan2(h-base.y-1.657,Math.hypot(u-x,z-v))}
    await s.prepare({mode:'walk',key,point,time})
    if(Math.hypot(g.walker.x-x,g.walker.z-z)>.1)throw Error('Blocked walk '+[x,z])
    if(bird)s.lens.fly({x:at,y:71,z:seat,yaw:Math.atan2(at-u,seat-v),
      pitch:Math.atan2(h-71,Math.hypot(at-u,seat-v)),fov:51})
  }else{
    const code=key==='3-1'?'H0256':'H0255'
    const stop=s.routes[key].stops.find(k=>k.code===code)
    await s.prepare({mode:'drive',key,s:stop.s+at,time,view,seat,stock:'valmet'})
    if(g.stock!=='valmet'||g.view!==view)throw Error('Incorrect tram or camera')
    Object.assign(g.train,{speed:at===0?1.7:3.5,holding:false})
    if(view==='saloon'){
      const {x,y,z}=s.camera.position
      s.lens.yaw=Math.atan2(x-u,z-v)-Math.atan2(-s.forward.x,-s.forward.z)
      s.lens.pitch=Math.atan2(h-y,Math.hypot(u-x,v-z))-Math.asin(s.forward.y)
    }
  }
  const start=s.camera.position.clone()
  for(let i=0;i<8;i++)s.frame(1/fps,walk?{forward:1}:{})
  const gl=s.gl,w=gl.drawingBufferWidth,H=gl.drawingBufferHeight
  const pixels=()=>s.display.domElement.toDataURL().split(',')[1]
  const read=()=>{
    const buf=new Uint8Array(w*H*4)
    gl.readPixels(0,0,w,H,gl.RGBA,gl.UNSIGNED_BYTE,buf)
    return buf
  }
  const result=pixels(),a=read(),groups=[]
  s.city.layers.objects.traverseVisible(obj=>{if(obj.isGroup&&obj.name.startsWith('Karhupuisto '))groups.push(obj)})
  if(!groups.length)throw Error('No Karhupuisto meshes')
  for(const obj of groups)obj.visible=false
  s.optics.render(s.ctx,settings.quality)
  const before=pixels(),b=read()
  for(const obj of groups)obj.visible=true
  let changed=0
  for(let i=0;i<a.length;i+=4)
    if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>30)changed++
  if(gl.getError()||s.city.failed.size||g.key!==key)throw Error('Render failed')
  const travel=s.camera.position.distanceTo(start)
  if(!bird&&travel<.08)throw Error('Stationary camera '+[view,key,travel])
  if(changed<100)throw Error('Park hidden '+[view,key,changed])
  return {pixels:result,before,changed,travel:travel.toFixed(2),cellCount:groups.length,
          camera:s.camera.position.toArray().map(n=>n.toFixed(2)),width:w,height:H}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--desktop', action='store_true')
    parser.add_argument('--compare', action='store_true', help='save matched frames without the park kit')
    args = parser.parse_args()
    mobile = not args.desktop
    out = OUT/'karhupuisto'/('mobile' if mobile else 'desktop')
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
          Object.assign(ratikka.settings,{weather:'clear',season:'summer'})
          return ratikka.settings.quality
        }""")
        assert quality == (0 if mobile else 1)
        for name in args.names or SHOTS:
            shot = page.evaluate(TAKE, SHOTS[name])
            (out/(name+'.png')).write_bytes(base64.b64decode(shot.pop('pixels')))
            before = shot.pop('before')
            if args.compare:
                (out/(name+'-before.png')).write_bytes(base64.b64decode(before))
            print(name, shot, flush=True)
        assert not errors, errors[:5]


if __name__ == '__main__':
    main()
