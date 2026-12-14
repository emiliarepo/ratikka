"""Repeatable player-height WebGL views of the seasonal encounters."""
import argparse
import base64

from browser import ROOT, OUT, chromium, hardware, serve

TAKE = """async ([name,hz,side])=>{
  const {stage:s,game:g,settings}=ratikka
  const {luxSites}=await import('/hetki/lux.js')
  const {jouluikkuna:w}=await import('/landmarks/stocka/index.js')
  const art=luxSites.find(a=>a.name===name)
  let key='12-0',hour=19,season='winter',point,target
  if(art){
    const {x,y,z,yaw}=art
    const d=name==='bloom'?10:name==='sails'?13:9
    point={x:x+d*Math.sin(yaw)+side*3*Math.cos(yaw),y,z:z+d*Math.cos(yaw)-side*3*Math.sin(yaw)}
    target={x,y:y+3.45,z}
  }else if(name==='window'||name==='ribbons'){
    const [x,y,z]=w.center
    point=name==='window'?{x:x+2*side,y:4.2,z:z-5.3}:{x:-202+side*7,y:5,z:103}
    target=name==='window'?{x,y:y-.25,z}:{x:-202,y:16,z:126}
  }else{
    throw Error(name)
  }
  point.bearing=Math.atan2(target.x-point.x,point.z-target.z)
  point.pitch=Math.atan2(target.y-point.y-1.6,Math.hypot(target.x-point.x,target.z-point.z))
  settings.season=season
  await s.prepare({mode:'walk',key,point,time:hour*3600+2.25})
  for(let i=0;i<hz/3;i++)s.frame(1/hz,{})
  const eye=s.camera.position
  const pixels=s.display.domElement.toDataURL().split(',')[1]
  const meshes=s.hetki.group.children.filter(m=>m.visible)
  if(!meshes.length||s.gl.getError()||s.city.failed.size)throw Error('Missing scene '+name)
  return {pixels,eye:eye.toArray().map(n=>n.toFixed(1)),parts:meshes.map(m=>m.count)}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--hz', type=int, choices=[15, 60], default=15)
    parser.add_argument('--side', type=int, choices=[-1, 1], default=1)
    parser.add_argument('--quality', type=int, choices=[0, 2], default=0)
    args = parser.parse_args()
    out = OUT/'season'/f'q{args.quality}-{args.hz}-{args.side}'
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as client:
        page = client.new_page(viewport=dict(width=800, height=450),
                               is_mobile=not args.quality, has_touch=not args.quality)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke', timeout=80000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
        print(hardware(page), flush=True)
        page.evaluate("""quality=>{
          ratikka.loading=true
          Object.assign(ratikka.settings,{quality,weather:'clear',
            shadows:!!quality,optics:!!quality,reflections:!!quality})
        }""", args.quality)
        names = page.evaluate("""async()=>['window','ribbons',
          ...(await import('/hetki/lux.js')).luxSites.map(a=>a.name)]""")
        for name in args.names or names:
            shot = page.evaluate(TAKE, [name, args.hz, args.side])
            (out/(name+'.png')).write_bytes(base64.b64decode(shot.pop('pixels')))
            print(name, shot, flush=True)
        assert not errors, errors[:5]


if __name__ == '__main__':
    main()
