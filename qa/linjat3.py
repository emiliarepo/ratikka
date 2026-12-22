"""Line 3 street inspection, matched gameplay eyes and ground traversals."""
import argparse
import base64
import json
from browser import ROOT, OUT, serve, chromium, hardware

# Walk eye (or the real Valmet cab, seat 6 or seat 8), aim, field of view.
SHOTS = {
    'kolmas': [254,-1333,234,11.8,-1349,66],
    'silta': [209,-1359,211,11.3,-1338,68],
    'door': [202,-1337,215,11.1,-1336,68],
    'west': [198,-1304,195,10,-1322,65],
    'mouth': [172,-1279,192,6,-1283,65],
    'kaarlen': [297,-1654,294,23,-1682,64],
    'drive': [294,-1687,291,23.8,-1714,68],
    'jut': [303,-1724,300,23,-1705,66],
    'square': [276,-1879,279,17,-1892,67],
    'east': [314,-1871,314,17,-1884,63],
    'park': [295,-1906,300,17,-1920,70],
    'play': [347,-1469,354,19,-1474,68],
    'lower': [131,-1795,130,22,-1812,67],
    'upper': [166,-1781,180,28,-1784,65],
    'hill': [356,-1486,348,18.3,-1473,63],
    'north': [298,-1620,298,25,-1643,66],
    'corner': [225,-1358,247,10,-1334,66],
    'bank': [303,-1685,299,24,-1701,68],
    'west2': [169,-1290,184,6,-1280,68],
    'cab0': [226,-1268,271,11,-1323,65,'3-0',-1],
    'cab1': [342,-1416,285,11,-1344,65,'3-1',-1],
    'seat0': [311,-1675,291,23,-1680,67,'3-0',6],
    'seat1': [308,-1708,291,23,-1705,67,'3-1',8],
    'cab2': [308,-1817,278,18,-1882,65,'3-0',-1],
    'cab3': [242,-1861,315,18,-1881,65,'3-1',-1],
}
WALKS = {
    'kolmas': [212,-1365.75,258,-1330.05],
    'silta': [209,-1361,212.7,-1291],
    'entry': [206,-1336.7,215.6,-1333.1],
    'west': [195,-1337,198.8,-1275],
    'toinen': [154,-1301.8,191,-1272.7],
    'terrace': [276,-1712.2,291.8,-1712.8],
    'terrace2': [291.8,-1712.8,293.8,-1674.8],
    'terrace3': [297.3,-1669.6,299.3,-1618],
    'square': [277,-1880,278,-1896],
    'east': [314,-1873,314,-1888],
    'park': [285,-1913,306,-1913],
    'driveway': [353,-1468.5,347.1,-1473.7],
    'driveway2': [347.1,-1473.7,360.2,-1490.3],
    'lower': [129.8,-1830,131.45,-1799],
    'pavement': [301,-1712,305.6,-1621],
    'upper': [145,-1781.2,179,-1783],
}
NORTH = {
    'viipuri': [149,-2304,148,17,-2292,65],
    'alppila': [-99,-2313,-94,23,-2331,65],
    'knoll': [-93,-2332,-89,24,-2324,67],
    'garage': [116,-2322,100,21,-2339,67],
    'side': [137,-2266,152,17,-2289,65],
    'cab4': [-9,-2300,-99,25,-2331,65,'3-0',-1],
    'cab5': [-82,-2332,3,22,-2308,65,'3-1',-1],
}
NORTH_WALKS = {
    'side': [153,-2289,132,-2263.7],
    'alppila': [-99.54,-2308.7,-98.09,-2324.53],
    'bend': [-98.09,-2324.53,-96.39,-2328.74],
    'turn': [-96.39,-2328.74,-93.26,-2332.2],
    'yard': [-93.26,-2332.2,-87,-2331.37],
    'return': [-87,-2331.37,-76.75,-2323.31],
}
SETUP = """async allowNarrow=>{
  const low=allowNarrow.low
  const a=window.ratikka,s=a.stage
  a.loading=true
  Object.assign(a.settings,{quality:low?0:2,season:'summer',weather:'clouds',resolution:1,
    shadows:!low,optics:!low,reflections:false})
  s.resize()
  await s.prepare({mode:'walk',key:'3-0',point:{x:206,z:-1337,tx:0,tz:-1},time:13*3600})
  const {createValmet}=await import('/vehicles/valmet/index.js')
  const {saloonCamera}=await import('/vehicles/saloon/camera.js')
  const {valmet}=await import('/vehicles/valmet/interior.js')
  const {Route}=await import('/core/route.js')
  const rails=await new Response((await fetch('/city/paths.rc')).body.pipeThrough(new DecompressionStream('gzip'))).json()
  const g=s.city.ground,tram=createValmet({line:'3',destination:'Meilahti'})
  s.scene.add(tram.group)
  // Diagnostic option for older builds with the 2 m stop furniture guard.
  // Never alter the platform, timetable, ground, tram or route records.
  if(allowNarrow.skip){
    const update=s.track.update.bind(s.track)
    s.track.update=(...args)=>{
      try{update(...args)}catch(e){
        if(e.message!=='Stop needs at least 2 m')throw e
        window.skippedStop=true
      }
    }
  }
  window.walk=async ([x,z,u,v])=>{
    await s.city.prepare({x,z,tx:0,tz:-1})
    const p=g.surface(x,z), n=Math.ceil(Math.hypot(u-x,v-z)*10)
    if(p.blocked)throw Error('Blocked start '+[x,z])
    const dx=(u-x)/n,dz=(v-z)/n
    let peak=0,i=0,total=0
    for(;i<n;i++){
      const prev=p.y
      if(!g.move(p,dx,dz))break
      peak=Math.max(peak,Math.abs(p.y-prev)/Math.hypot(dx,dz))
      total+=Math.abs(p.y-prev)
    }
    return {i,n,peak,total}
  }
  window.shoot=async ([x,z,u,h,v,fov,key,seat])=>{
    await s.city.prepare({x,z,tx:0,tz:-1})
    tram.group.visible=!!key
    const base=g.surface(x,z)
    let y=base.y+1.657
    if(key){
      const route=new Route(key,rails.routes[key])
      tram.place(route,route.nearest(x,z).s)
      tram.update({night:0})
      tram.group.updateMatrixWorld(true)
      if(seat<0)tram.cabView(s.camera,{})
      else saloonCamera(s.camera,tram,valmet,null,seat)
      ;({x,y,z}=s.camera.position)
    }
    s.lens.fly({x,y,z,yaw:Math.atan2(x-u,z-v),pitch:Math.atan2(h-y,Math.hypot(x-u,z-v)),fov})
    s.game.clock=13*3600
    for(let i=0;i<5;i++)s.frame(low?1/15:1/60,{})
    if(s.gl.getError()||s.city.failed.size)throw Error('WebGL or tile failure')
    return {x,y,z,blocked:base.blocked&&!key,skippedStop:!!window.skippedStop,pixels:s.display.domElement.toDataURL().split(',')[1]}
  }
}"""


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('names',nargs='*')
    parser.add_argument('--low',action='store_true')
    parser.add_argument('--tag',default='after')
    parser.add_argument('--north',action='store_true')
    parser.add_argument('--skip-narrow-stop',action='store_true')
    args=parser.parse_args()
    shots=NORTH if args.north else SHOTS
    walks=NORTH_WALKS if args.north else WALKS
    out=OUT/'linjat3'/args.tag
    out.mkdir(exist_ok=True,parents=True)
    view=dict(width=844,height=390) if args.low else dict(width=1200,height=800)
    with serve(ROOT/'web') as url, chromium() as client:
        page=client.new_page(viewport=view,is_mobile=args.low,has_touch=args.low)
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke',timeout=80000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'),errors
        print(hardware(page))
        page.evaluate(SETUP,dict(low=args.low,skip=args.skip_narrow_stop))
        for name in args.names or shots:
            data=page.evaluate('shot=>window.shoot(shot)',shots[name])
            (out/(name+('-low' if args.low else '')+'.png')).write_bytes(base64.b64decode(data.pop('pixels')))
            print(name,json.dumps(data),flush=True)
            assert not data['blocked'],name
        for name,line in walks.items():
            for path in (line,line[2:]+line[:2]):
                result=page.evaluate('line=>window.walk(line)',path)
                print(name,result,flush=True)
                if args.tag=='after':
                    assert result['i']==result['n'],name
                    assert result['peak']<(.38 if name=='entry' else .21),name
        if args.tag=='after' and not args.north:
            for x,z in ((233.42,-1318.72),(186.21,-1288.22),(281.17,-1683.45),(300,-1685)):
                assert page.evaluate('''async ([x,z])=>{
                  const city=window.ratikka.stage.city
                  await city.prepare({x,z,tx:0,tz:-1})
                  const p=city.ground.surface(x,z)
                  return p.blocked && p.kind!=='water' && !p.missing
                }''',[x,z]),(x,z)
        assert not errors,errors[:5]


if __name__=='__main__':
    main()
