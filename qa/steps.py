"""Render both H0614 and H0342 approaches and traverse every reviewed tread."""
from browser import ROOT,serve,chromium,hardware
out=ROOT/'.local/captures/steps'
out.mkdir(exist_ok=True,parents=True)
with serve(ROOT/'web') as url,chromium() as browser:
 page=browser.new_page(viewport={'width':960,'height':540})
 errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 page.route('**/duties.html',lambda r:r.fulfill(content_type='text/html',body='<style>body{margin:0}</style><script type=importmap>{"imports":{"three":"./vendor/build/three.module.js"}}</script><canvas></canvas>'))
 page.goto(url+'/duties.html')
 print(hardware(page),flush=True)
 page.evaluate("""async()=>{
  const {makeStage}=await import('./view/stage.js')
  window.s=await makeStage(document.querySelector('canvas'),{quality:1,shadows:false,resolution:1,reduced:true,fov:57,volume:0,muted:true,season:'summer',weather:'clear'},()=>{})
  window.g=s.game
 }""")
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
    const results=[]
    for(const f of flights){
     const length=f.run*f.count
     for(const side of [-.7,0,.7])for(const direction of [1,-1]){
      const start=direction===1?-.35:length+.35
      const x=f.x+start*f.tx-side*f.tz,z=f.z+start*f.tz+side*f.tx
      const p=h.surface(x,z)
      const n=Math.ceil((length+.7)*hz/1.5),step=direction*(length+.7)/n
      const levels=new Set()
      if(p.blocked)throw Error('Blocked landing')
      for(let j=1;j<=n;j++){
       if(!h.move(p,step*f.tx,step*f.tz))throw Error('Blocked at '+JSON.stringify(p))
       const q=(start+step*j)/f.run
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
    return [key,hz,g.pose,results]
   }""",[key,end,hz]),flush=True)
   page.screenshot(path=out/f'{key}-{hz}.png')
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
     display.render(scene,camera)
    }""",[eye,aim])
    page.screenshot(path=out/(name+'.png'))
 assert not errors,errors
