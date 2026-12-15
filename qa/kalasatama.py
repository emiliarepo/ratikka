"""Render matched views with the surface stage, original REDI shell and daylight alignment."""
import base64
import gzip
import json
from browser import ROOT, OUT, serve, chromium

SETUP = """async ([data,quality])=>{
  const a=window.ratikka,s=a.stage
  a.loading=true
  Object.assign(a.settings,{quality:quality==='light'?0:2,season:'summer',weather:'clouds',
    resolution:1,shadows:quality==='high',optics:quality==='high',reflections:false})
  s.resize()
  await s.prepare({mode:'drive',key:'13-0',time:48600,s:1246,view:'exterior'})
  const {createRedi}=await import('/landmarks/redi/index.js')
  const {createKalasatama}=await import('/metro/kalasatama/index.js')
  const {createM300}=await import('/metro/m300/index.js')
  const {doorsAt}=await import('/metro/service.js')
  const {alignment}=await import('/metro/bore/alignment.js')
  const room=createKalasatama(quality),train=createM300()
  s.scene.getObjectByName('Kalasatama')?.removeFromParent()
  s.city.redi.group.removeFromParent()
  s.city.redi=s.city.ground.redi=createRedi(true)
  s.city.layers.landmarks.add(s.city.redi.group)
  s.scene.add(room.group,train.group)
  const routes=data.directions.map(d=>alignment(d,data.stations))
  return ([id,hz,view])=>{
    const route=routes[id],stop=data.directions[id].stops.find(p=>p.station==='1000107')
    const side=id?-1:1,edge=id?-17.63:-10.42
    const v=t=>edge+side*t
    const angle=Math.atan2(.222,.975),c=Math.cos(angle),b=Math.sin(angle)
    function fly(u,y,v,r,h,t){
      const x=1742+c*u-b*v,z=-1942+b*u+c*v,dx=c*(u-r)-b*(v-t),dz=b*(u-r)+c*(v-t)
      s.lens.fly({x,y,z,pitch:Math.atan2(h-y,Math.hypot(dx,dz)),yaw:Math.atan2(dx,dz),fov:64})
    }
    const approach=view==='approach'
    for(let i=0;i<=2*hz;i++){
      train.update(route,stop.s-(approach?128-10*i/hz:0),approach?0:doorsAt(i/hz),'right')
    }
    if(approach)fly(-13-side*66,14.89,v(-1.68),-13,14.8,v(-1.68))
    else if(view==='exit')fly(-30,14.94,v(1.46),-24.5,15,v(3.9))
    else if(view==='platform')fly(7,14.95,v(2.15),-24,14.9,v(1.25))
    else {
      const door=train.door(Number(view.slice(4)),'right')
      const u=c*(door.x-1742)+b*(door.z+1942)
      fly(u,14.87,v(-.83),u,14.55,v(4))
    }
    for(let i=0;i<5;i++)s.frame(1/hz,{})
    if(s.gl.getError()||s.city.failed.size||!s.city.redi.group.visible)throw Error('surface stage failed')
    return document.querySelector('#world').toDataURL('image/png').split(',')[1]
  }
}"""

if __name__ == '__main__':
    data = json.loads(gzip.decompress((ROOT / '.local/metro-daylight/metro.rc').read_bytes()))
    output = OUT / 'kalasatama'
    output.mkdir(parents=True, exist_ok=True)
    with serve(ROOT / 'web') as url, chromium() as client:
        for quality in ('light', 'high'):
            page = client.new_page(viewport=dict(width=960, height=540))
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(url + '/?qa')
            page.wait_for_function('window.__ratikkaSmoke', timeout=80000)
            assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
            render = page.evaluate_handle(SETUP, [data, quality])
            for direction in (0, 1):
                for hz in (15, 60):
                    for view in ('platform', 'exit', 'approach', *(f'door{i}' for i in range(12))):
                        name = f'{quality}-{direction}-{hz}-{view}.png'
                        pixels = render.evaluate('(render,args)=>render(args)', [direction, hz, view])
                        (output / name).write_bytes(base64.b64decode(pixels))
                        assert not errors, errors
                        print(name, flush=True)
            page.close()

    from PIL import Image, ImageChops, ImageStat

    sheet = Image.new('RGB', (12 * 160, 8 * 90))
    for j, quality in enumerate(('light', 'high')):
        for direction in (0, 1):
            differences = []
            for i, view in enumerate([*(f'door{i}' for i in range(12)), 'platform', 'exit', 'approach']):
                pair = []
                for k, hz in enumerate((15, 60)):
                    image = Image.open(output / f'{quality}-{direction}-{hz}-{view}.png').convert('RGB')
                    pair.append(image)
                    if i < 12:
                        sheet.paste(image.resize((160, 90)), (160*i, 90*(4*j+2*direction+k)))
                differences.append(sum(ImageStat.Stat(ImageChops.difference(*pair)).mean)/3)
            print(quality, direction, 'maximum mean RGB difference', max(differences))
    sheet.save(output / 'jambs.jpg', quality=92)
