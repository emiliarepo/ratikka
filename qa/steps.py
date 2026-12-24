"""Render both H0614 and H0342 approaches and traverse every packed flight at both quality extremes."""
import gzip
import json
from browser import ROOT,serve,chromium,hardware
from graphics import IMPORTS
out=ROOT/'.local/captures/steps'
out.mkdir(exist_ok=True,parents=True)
city=ROOT/'web/city'
flights=[]
for cell in json.loads((city/'city.json').read_bytes())['cells']:
 raw=json.loads(gzip.decompress((city/'tiles'/f'{cell}.rc').read_bytes()))
 flights.extend((cell,row['source'],row['axis']) for row in raw.get('steps',[]))
assert len(flights)>2, 'Run python -m compiler.steps --apply first'
assert len({key for _,pair,_ in flights for key in pair})==2*len(flights)

with serve(ROOT/'web') as url,chromium() as browser:
 for quality in (0,2):
  page=browser.new_page(viewport={'width':960,'height':540})
  errors=[]
  page.on('pageerror',lambda e: errors.append(str(e)))
  page.route('**/duties.html',lambda r:r.fulfill(content_type='text/html',body='<style>body{margin:0}</style>'+IMPORTS+'<canvas></canvas>'))
  page.goto(url+'/duties.html')
  print(hardware(page),flush=True)
  page.evaluate("""async quality=>{
   const {makeStage}=await import('./scene/stage.js')
   const {wholeMapNativeStreetRelease:rooms}=await import('./stations/metro/admission/whole-map-native-roster.js')
   window.s=await makeStage(document.querySelector('canvas'),{quality,shadows:false,resolution:1,reduced:true,fov:57,volume:0,muted:true,season:'summer',weather:'clear'},()=>{},rooms)
   window.g=s.game
  }""",quality)
  for key,end in [('2-1',False),('2-0',True),('12-0',False),('12-1',True)]:
   for hz in (15,60):
    print(page.evaluate("""async ([key,end,hz])=>{
     const r=s.routes[key],index=end?r.stops.length-1:0
     await s.prepare({key,mode:'drive',index,time:43200})
     for(let i=0;i<hz/5;i++)s.frame(1/hz,{})
     const h=s.city.ground
     if(s.gl.getError()||s.city.failed.size||!Number.isFinite(g.pose.y))throw Error(key)
     if(key.startsWith('12-')){
       if(h.tiles.get('-3_-19')?.flights)throw Error('Control loaded distant stairs')
       return [key,hz,g.pose]
     }
     const flights=h.tiles.get('-3_-19')?.flights
     if(flights?.length!==2)throw Error('Missing H0614 stairs')
     return [key,hz,g.pose]
    }""",[key,end,hz]),flush=True)
    page.screenshot(path=out/f'{quality}-{key}-{hz}.png')
   if key=='2-1':
    for name,eye,aim in [
     ('north',[-551.5,18.55,-3545],[-548,20,-3533]),
     ('south',[-532.4,19.65,-3481],[-530,21,-3469]),
     ('spawn',[-510,18.5,-3516],[-548,20,-3533]),
     ('north-down',[-546.5,24.1,-3524.5],[-550.5,17,-3541.6]),
     ('south-down',[-528,24.6,-3462.6],[-531.5,17.8,-3478])]:
     page.evaluate("""([eye,aim])=>{
      const {camera,display,scene}=s
      camera.position.fromArray(eye);camera.lookAt(...aim)
      display.beginFrame()
      display.render(scene,camera)
     }""",[eye,aim])
     page.screenshot(path=out/f'{quality}-{name}.png')
  for cell,source,axis in flights:
   for hz in (15,60):
    for direction in (1,-1):
     print(page.evaluate("""async ([cell,source,axis,hz,dir])=>{
     const [x,z,b,c]=axis,length=Math.hypot(b-x,c-z)
     const tx=dir*(b-x)/length,tz=dir*(c-z)/length
     const point={x:(dir>0?x:b)-tx*.85,z:(dir>0?z:c)-tz*.85,
       tx,tz,bearing:Math.atan2(tx,-tz),pitch:dir>0?-.12:-.61}
     await s.prepare({key:'2-1',mode:'walk',point,time:43200})
     for(let i=0;i<hz/5;i++)s.frame(1/hz,{})
     const h=s.city.ground
     const flights=h.tiles.get(cell)?.flights.filter(f=>f.source.join()==source.join())
     if(flights?.length!==1||!s.city.active.get(cell)?.props?.getObjectByName('Portaat')||
        s.gl.getError()||s.city.failed.size)throw Error('Missing stair '+source)
     const results=[]
     for(const f of flights){
      const length=f.run*f.count
      const offset=Math.min(.7,f.width/2-.35),margin=f.landing+.35
      for(const side of [-offset,0,offset]){
       const direction=dir
       const start=direction===1?-margin:length+margin
       const x=f.x+start*f.tx-side*f.tz,z=f.z+start*f.tz+side*f.tx
       const p=h.surface(x,z)
       const n=Math.ceil((length+2*margin)*hz/1.5),step=direction*(length+2*margin)/n
       const levels=new Set()
       if(p.blocked)throw Error('Blocked landing')
       for(let j=1;j<=n;j++){
        if(!h.move(p,step*f.tx,step*f.tz))throw Error('Blocked at '+JSON.stringify(p))
        const q=(start+step*j)/f.run
        if(q<0&&q*f.run>=-f.landing&&Math.abs(p.y-f.y)>1e-5)throw Error('Lower landing')
        if(q>f.count&&(q-f.count)*f.run<=f.landing&&Math.abs(p.y-f.y-f.count*f.rise)>1e-5)throw Error('Upper landing')
        if(q>0&&q<f.count&&Math.abs(q-Math.round(q))>1e-7){
         const i=Math.floor(q)+1
         if(Math.abs(p.y-f.y-i*f.rise)>1e-5)throw Error('Tread mismatch '+q)
         levels.add(i)
        }
       }
       if(levels.size!==f.count)throw Error('Skipped tread')
       results.push(levels.size)
      }
     }
     return [source,hz,dir,results]
     }""",[cell,source,axis,hz,direction]),flush=True)
     page.screenshot(path=out/f'{quality}-{source[0]}-{hz}-{direction}.png')
  assert not errors,errors
  page.close()
