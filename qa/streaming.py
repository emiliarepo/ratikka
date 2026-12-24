"""Profile real city queue work at matched camera positions in the expanded city."""
import argparse
import base64
import json

from browser import ROOT, chromium, serve

PROFILE = """async ([key,start,quality])=>{
  const {stage:s,settings}=ratikka, {city:c,routes,gl}=s
  settings.quality=quality
  s.resize()
  const pose=i=>routes[key].pose(start+i*35)
  await c.prepare(pose(0),undefined,true)
  const data={key,quality,changes:0,newMaterials:0,uploads:0,repeats:0,repeatBytes:0,queueMs:0,peakMs:0}
  const land=new WeakSet(),seen=new WeakSet()
  const {backend}=s.display,[card,name]=backend.gl?[backend.gl,'texSubImage2D']:[backend.device.queue,'writeTexture'],upload=card[name]
  card[name]=function(...args){
    const src=args.find(arg=>land.has(arg))
    if(src){
      data.uploads++
      if(seen.has(src)){
        data.repeats++
        data.repeatBytes+=src.byteLength
      }
      seen.add(src)
    }
    return upload.apply(this,args)
  }
  const draw=p=>{
    for(const {tile} of c.active.values()){
      land.add(tile.ground)
      if(tile.edgePixels)land.add(tile.edgePixels.data)
    }
    s.lens.free={x:p.x,y:p.y+2.5,z:p.z,yaw:-p.bearing,pitch:-.12,fov:66}
    s.frame(0,{})
    if(gl.isContextLost()||gl.getError()||!s.display.info.render.drawCalls||
       s.camera.position.distanceTo(s.lens.free)>.01)throw Error('Bad view')
  }
  draw(pose(0))
  for(let i=1;i<=16;i++){
    const p=pose(i),previous=new Map(c.active)
    c.select(p.x,p.z,p.tx,p.tz)
    while(c.renderQueue.length){
      const t=performance.now()
      c.process()
      const elapsed=performance.now()-t
      data.queueMs+=elapsed
      data.peakMs=Math.max(data.peakMs,elapsed)
      if(c.pending.size)await Promise.race(c.pending.values())
    }
    for(const [k,r] of c.desired){
      const old=previous.get(k),row=c.active.get(k)
      if(row?.level!==r.level||!row.field.parent||c.failed.size)throw Error('Incomplete queue')
      if(old&&old.level!==row.level){
        data.changes++
        if(old.field.material!==row.field.material)data.newMaterials++
      }
    }
    draw(p)
    await new Promise(requestAnimationFrame)
  }
  card[name]=upload
  if(!data.changes||!data.uploads)throw Error('Missing transitions or uploads')
  return data
}"""

CHECK = """async ()=>{
  const {stage:s,pages}=ratikka, {city:c,routes}=s
  c.quality=0
  const centre={x:96,z:96}, east={x:300,z:96}
  const move=async p=>{
    await c.prepare(p,undefined,true)
    c.process(Infinity)
    if(c.failed.size||c.renderQueue.length||c.loaded.size)throw Error('Incomplete queue')
    return c.active.get('0_0')
  }
  const first=await move(centre)
  if(first.level!==0||!first.tile.edgePixels)throw Error('Missing detailed ground')
  let materials=0,geometries=0
  first.field.material.addEventListener('dispose',()=>materials++)
  first.field.geometry.addEventListener('dispose',()=>geometries++)
  pages.show('trip')
  pages.map.focus(east.x,east.z,100)
  pages.hide()
  const second=await move(east)
  if(second.level!==1||second.field.material!==first.field.material||materials||
     geometries!==1||first.field.parent||!second.field.parent)throw Error('Bad demotion')
  const near=await move(centre)
  if(near.level!==0||near.field.material!==first.field.material||materials)
    throw Error('Bad promotion')
  const jump=c.prepare(routes['15-1'].pose(340),undefined,true)
  const pending=[...c.pending.values()]
  if(!pending.length||materials!==1||near.field.parent)throw Error('Bad eviction')
  const back=await move(centre)
  await Promise.all([jump,...pending])
  if(back.field.material===first.field.material||materials!==1||!back.field.parent||
     c.failed.size||c.pending.size||c.loaded.size||c.active.size!==c.desired.size||
     [...c.active.keys()].some(k=>!c.desired.has(k)))throw Error('Stale tile after return')
  return {superseded:pending.length,materials,geometries}
}"""

DRIVE = """async ([key,mode,hz,quality])=>{
  const {stage:s,settings}=ratikka, {city:c,game:g,gl}=s
  settings.quality=quality
  s.resize()
  const {cellKey}=await import('./town/ground/spatial.js')
  const walk=mode==='walk', r=s.routes[key]
  const index=r.stops.findIndex(v=>v.name==='Kaisaniemenpuisto')
  const start={'12-0':215,'12-1':7000,'15-1':340}[key]
  const options=walk?{index,view:'follow'}:{s:start,view:'cab',manual:{speed:10,holding:false}}
  await s.prepare({mode,key,time:30600,...options},undefined,true)
  if(walk){
    g.walker.bearing=r.pose(r.stops[index].s+4.1).bearing+Math.PI
    const {x,z,bearing}=g.walker
    // Start near the normal 34 m reselection threshold at walking speed.
    await c.prepare({x:x-31*Math.sin(bearing),z:z+31*Math.cos(bearing)},undefined,true)
  }
  s.frame(0,{})
  const generation=c.generation, initial=walk?g.meters:g.train.s
  const frames=[], stats={key,mode,hz,quality}
  for(let i=1;i<=5*hz;i++){
    s.frame(1/hz,{power:.32,forward:1})
    if(i===1||i===5*hz)frames.push(s.display.domElement.toDataURL().split(',')[1])
    const {x,z}=s.camera.position
    if(c.active.get(cellKey(x,z))?.field.parent!==c.layers.terrain)throw Error('Missing ground')
    if(c.failed.size||gl.isContextLost()||gl.getError()||!s.display.info.render.drawCalls)
      throw Error('Bad frame')
    await new Promise(requestAnimationFrame)
  }
  stats.metres=(walk?g.meters:g.train.s)-initial
  stats.selections=c.generation-generation
  stats.cars=s.life.cars.length
  if(stats.metres<5||!stats.selections||g.rate!==1)throw Error('Missing motion')
  return {frames,stats}
}"""


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--city-js',help='Override emitted city.js with a compiled baseline')
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument('--check',action='store_true',help='Test map, cancellation and tile lifetime')
    mode.add_argument('--drive',help='Save fixed-step cab and walking views here')
    args=parser.parse_args()
    with serve(ROOT/'web') as url, chromium() as browser:
        p=browser.new_page(viewport=dict(width=720,height=405))
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        if args.city_js:
            p.route('**/scene/city.js',lambda route:route.fulfill(path=args.city_js))
        p.goto(url+'/?qa')
        p.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")',timeout=120000)
        p.evaluate('ratikka.loading=true')
        if args.check:
            print(p.evaluate(CHECK))
            assert not errors,errors
            return
        for q in (0,2):
            if args.drive:
                out=ROOT/args.drive
                out.mkdir(parents=True,exist_ok=True)
                for key,mode in [('12-0','drive'),('12-1','drive'),('15-1','drive'),('12-1','walk')]:
                    for hz in (15,60):
                        result=p.evaluate(DRIVE,[key,mode,hz,q])
                        print(json.dumps(result['stats']),flush=True)
                        assert not errors,errors
                        for i,frame in enumerate(result['frames']):
                            (out/f'{key}-{mode}-{hz}-{q}-{i}.png').write_bytes(base64.b64decode(frame))
                continue
            for key,start in [('12-0',90),('12-1',6800),('15-1',280),('10-0',1200)]:
                print(json.dumps(p.evaluate(PROFILE,[key,start,q])),flush=True)
                assert not errors,errors


if __name__=='__main__':
    main()
