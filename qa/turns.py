from browser import ROOT,serve,chromium,hardware
out=ROOT/'.local/captures/turns'
out.mkdir(exist_ok=True,parents=True)
with serve(ROOT/'web') as url,chromium() as browser:
 page=browser.new_page(viewport={'width':960,'height':540})
 page.on('pageerror',lambda e: print(e))
 page.route('**/duties.html',lambda r:r.fulfill(content_type='text/html',body='<style>body{margin:0}</style><script type=importmap>{"imports":{"three":"./vendor/build/three.module.js","three/webgpu":"./vendor/build/three.webgpu.js","three/tsl":"./vendor/build/three.tsl.js"}}</script><canvas></canvas>'))
 page.goto(url+'/duties.html')
 print(hardware(page),flush=True)
 page.evaluate("""async()=>{
  const {makeStage}=await import('./view/stage.js')
  window.s=await makeStage(document.querySelector('canvas'),{quality:1,shadows:false,resolution:1,reduced:true,fov:57,volume:0,muted:true,season:'summer',weather:'clear'},()=>{})
  window.g=s.game
 }""")
 for k in ['12-0','12-1']:
  print(page.evaluate("""async key=>{
   const run=s.table.runs[key][0].find(r=>r.next&&r.start>42000)
   window.run=run
   const time=run.arrive.at(-1)
   await s.prepare({key,mode:'ride',time:time-2,s:s.routes[key].last,rideId:run.uid,offset:0,view:'saloon'})
   window.train=s.fleet.player
   const r=g.route,p=r.pose(r.last-32,-17),a=r.pose(r.last)
   window.eye=[p.x,p.y+9,p.z],window.aim=[a.x,a.y+1,a.z]
   return {key,start:run.start,time,next:run.next.start,eye,aim}
  }""",k),flush=True)
  for phase,t in [('arrive','run.arrive.at(-1)-.01'),('hold','run.arrive.at(-1)+6'),('depart','run.next.start+6')]:
   pose=page.evaluate("""()=>{
    g.clock="""+t+"""
    s.frame(0,{})
    const {camera,display,scene}=s
    const seat=camera.position.toArray()
    camera.position.fromArray(eye);camera.lookAt(...aim)
    display.render(scene,camera)
    return {seat,key:g.key,number:g.number,open:g.train.doors,same:s.fleet.player===train,people:s.fleet.passengers.map(p=>p.id)}
   }""")
   assert pose['same']
   if phase=='arrive':
    before=pose
   if phase=='hold':
    assert pose['number']==before['number'] and pose['people']==before['people']
    assert pose['key']!=before['key'] and pose['open']>.99
    assert max(abs(p-q)for p,q in zip(pose['seat'],before['seat']))<.002
   page.screenshot(path=out/(k+'-'+phase+'.png'))
  print(page.evaluate("""async()=>{
    await s.prepare({mode:'walk',key:run.next.key,index:0,time:run.arrive.at(-1)-.5})
    const first=s.fleet.visible.find(v=>v.entry.uid===run.vehicle).train
    const people=s.fleet.passengers.map(p=>p.id)
    g.clock=run.arrive.at(-1)-.5
    const dt=[]
    for(let i=0;i<60;i++){
      const before=performance.now()
      s.frame(1/15,{})
      dt.push(performance.now()-before)
      if(!s.fleet.visible.some(v=>v.train===first&&v.entry.uid===run.vehicle))throw Error('replaced model')
      if(s.fleet.passengers.map(p=>p.id).join()!=people.join())throw Error('passengers changed')
    }
    const boardable=g.boardable()?.uid===run.vehicle
    if(!boardable) throw Error("not boardable during hold")
    return {boardable,people:people.length,turnMs:dt.slice(6,10),medianMs:dt.sort((a,b)=>a-b)[30],maxMs:dt.at(-1)}
  }"""),flush=True)
  page.screenshot(path=out/(k+'-walk.png'))
