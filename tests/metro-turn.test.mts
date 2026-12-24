import {saloonFor} from '../web/vehicles/m300/saloon.js'
import {saloonPlace} from '../web/vehicles/saloon/camera.js'
import {M300_FLOOR} from '../web/vehicles/m300/geometry.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Quaternion,Raycaster,Vector3} from 'three'
import {createBores} from '../web/stations/tunnel/index.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {MetroClient} from '../web/scene/metro-client.js'
import {Controls} from '../web/ui/controls.js'
import {Dispatch} from '../web/travel/metro/dispatch.js'
import {shift,week} from '../web/travel/metro/service.js'
import {createMetroTrain} from '../web/vehicles/m300/index.js'
import {geometry,geometryDir,withStationCanvas} from './fixtures/metro-geometry.mjs'

test('A held M2 occupies one path through both switches, even after Continue', {skip:!geometryDir},()=>{
  const {service}=geometry([]),pocket=service.tapiola!
  const [east,west]=service.routes
  const i=pocket.duties.findIndex((d,i)=>i>0&&pocket.duties[i-1].end>d.input.end)
  const subject=pocket.duties[i],next=pocket.duties[i+1]
  assert(subject&&next)
  for(const offset of [0,week]){
    const dispatch=new Dispatch(service)
    const run=subject.input,at=offset+run.end
    const f=west.sample(run,at-4,offset)
    for(let n=0;n<=900;n++)dispatch.protect(west,f,at+n)
    const timing=pocket.timing(subject,offset,dispatch.changes)
    assert.equal(timing.times[0],run.end+900)
    assert(timing.end>subject.end)
    assert.equal(timing.end,subject.output.start+shift(subject.output,offset,-1,dispatch.changes))
    assert(pocket.timing(next,offset,dispatch.changes).times[0]>timing.times[1])
    const resume=offset+timing.times[1]+4
    const restored=new Dispatch(service)
    assert(restored.load(service,JSON.parse(JSON.stringify(dispatch.save(service,resume)))))
    assert.deepEqual(pocket.timing(subject,offset,restored.changes),timing)
    for(let t=resume;t<offset+timing.end;t+=.67){
      const inPocket=[...pocket.frames(t,0,restored.changes),...pocket.frames(t,1,restored.changes)]
      assert.equal(inPocket.filter(r=>pocket.id(r.run)===subject.id).length,1)
      for(const route of [east,west])
        assert(!route.at(t,restored.changes).some(r=>pocket.id(r.run)===subject.id))
    }
    const out=east.at(offset+timing.end,restored.changes).find(r=>r.run===subject.output)
    assert(out)
    assert.equal(out.s,east.stops[0].s)
    assert.equal(out.speed,0)
  }
})

test('Drive the actual M2 to Tapiola, wait in the pocket, reverse cabs and return to platform 1',{skip:!geometryDir},()=>{
  const {service}=geometry([]),[east,west]=service.routes,pocket=service.tapiola!
  const target=pocket.duties.find(d=>d.times[0]>27000)!
  let j=new MetroJourney(service,[])
  const index=west.stops.length-2
  j.start({mode:'drive',index,direction:1,line:'M2',time:target.input.calls[index].arrive})
  assert.equal(j.train!.run,target.input)
  assert.equal(j.reverse(),false)
  assert(j.toggleDoors())
  const mark=west.stops[index+1].s
  for(let n=0;n<60*240&&j.train!.stop!==index+1;n++){
    const f=j.train!
    j.advance(1/60,mark-f.s<=f.speed**2/2.5+.15?{brake:1}:{power:1})
  }
  assert.equal(j.train!.stop,index+1)
  assert.ok(j.train!.s<mark)
  assert(j.toggleDoors())
  j.advance(90,{brake:1})
  assert(!j.reverse())
  assert(j.toggleDoors())
  j.advance(2,{brake:1})
  assert.equal(j.turnbackGap,mark-j.train!.s)
  assert(!j.reverse())
  for(let step=0;step<180&&j.train!.s<mark;step++)j.advance(1/60,{power:1})
  assert.equal(j.train!.s,mark)
  assert(j.canTurn)
  assert(j.reverse())
  const pose=()=>{
    const f=j.train!
    return (f.path??j.route).pose(f.s)
  }
  function resume(){
    const save=j.save()
    assert(save)
    const fresh=new MetroJourney(service,[])
    assert(fresh.restore(JSON.parse(JSON.stringify(save))))
    assert.deepEqual(fresh.save(),save)
    j=fresh
  }
  const touch={innerHTML:''},saved:ReturnType<MetroJourney['save']>[]=[]
  const world={
    shared:true,get journey(){return j},get inputMode(){return j.changingEnds?'walk':j.mode},
    advance(dt:number){j.advance(dt,{})},render(){},
  }
  const input=Object.assign(Object.create(Controls.prototype),{touch,holds:new Map(),
    app:{metro:world,playing:true,settings:{touch:true},stage:{game:{},lens:{}}}})
  const client=Object.assign(Object.create(MetroClient.prototype),{world,
    app:{input,playing:true,stage:{},save(){saved.push(j.save())}}})
  let changed=false,waited=0,steps=0
  for(let step=0;j.turning&&step<18000;step++){
    const p=pose(),clock=j.clock
    if(j.crossing)client.frame(clock*1000,.1)
    else j.advance(.1,j.changingEnds?{forward:-1,right:.008}:{power:1})
    if(j.canChangeCab){
      if(!waited)resume()
      waited++
      if(waited===4000){
        assert(j.reverse())
        assert(!j.reverse())
        assert(!j.toggleDoors())
        assert.equal(j.direction,1)
        assert(!j.canTakeOver)
        assert.equal(j.save(),null)
      }
    }else if(j.changingEnds&&!j.crossing){
      assert.equal(j.train!.speed,0)
      steps++
      if(steps===150)resume()
      if(j.canTakeOver){
        assert.ok(steps>330)
        assert(j.takeOver())
        input.draw()
        assert(j.settling)
        assert.equal(j.direction,0)
      }
    }else if(j.direction===0&&!j.changingEnds&&!changed){
      changed=true
      assert.match(touch.innerHTML,/data-hold="power"/)
      assert.match(touch.innerHTML,/data-hold="brake"/)
      assert.equal(saved.length,1)
      assert.equal(j.save()?.direction,0)
      resume()
    }
    const q=pose()
    assert(Math.hypot(p.x-q.x,p.z-q.z)<1.405)
    assert(Math.abs(j.clock-clock-.1)<1e-8)
    if(step%17===0){
      const stock=[...j.frames(0),...j.frames(1)].filter(f=>pocket.id(f.run)===target.id)
      assert.equal(stock.length,1)
      assert.equal(stock[0],j.train)
    }
    if(step===121||changed&&step%263===0)resume()
  }
  assert(changed&&!j.turning)
  assert.equal(j.direction,0)
  assert.equal(j.train!.run,target.output)
  assert.equal(j.train!.s,east.stops[0].s)
  assert.equal(j.train!.speed,0)
  assert(j.toggleDoors())
  j.advance(2,{brake:1})
  assert.equal(j.train!.doors,1)
  resume()
})

test('The two cabs share one stationary train with three open gangways',{skip:!geometryDir},()=>{
  const {service}=geometry([]),pocket=service.tapiola!,duty=pocket.duties[0]
  const train=withStationCanvas(()=>createMetroTrain({detail:'near'}))
  function face(direction:0|1){
    const frame=pocket.frame(duty,duty.times[2]-10,0,direction)
    train.update(frame.path,frame.s,0)
    train.group.updateMatrixWorld(true)
  }
  function eye(x:number,z:number,h:number){
    const room=saloonFor('M300'),at=new Vector3()
    saloonPlace(train,room,{...room.sectionAt(z),x,y:M300_FLOOR+h,z},at,new Quaternion())
    return at
  }
  try{
    face(1)
    for(const x of [-.4,0,.4])for(const height of [.25,1.66,1.86]){
      const a=eye(x,-39.31,height),b=eye(x,39.31,height)
      const ray=new Raycaster(a,b.clone().sub(a).normalize(),0,b.distanceTo(a))
      assert.equal(ray.intersectObject(train.group).length,0,'aisle obstruction at '+[x,height])
    }
    const steps=Array.from({length:79},(_,i)=>eye(.26,i-39,1.66))
    face(0)
    for(const [i,p] of steps.entries())assert(p.distanceTo(eye(-.26,39-i,1.66))<.001)
  }finally{train.dispose()}
})

test('Tapiola switch clearances include both edges of an M300 on approach, turnaround and departure',{skip:!geometryDir},()=>{
  const {data,service}=geometry([]),pocket=service.tapiola!
  const bore=createBores(data,'light')
  const {times}=pocket.duties[0],ray=new Raycaster()
  try{
    for(const [t,marks] of [
      [times[0],[107,149,179,197,214,258,335,395,442,484]],
      [times[3],[-42,0,45,103,170,195,225,249,262,349]],
    ] as const){
      const path=pocket.frame(pocket.duties[0],t,0).path!
      for(const s of marks){
        const p=path.pose(s)
        bore.update(p)
        bore.group.updateMatrixWorld(true)
        const meshes=bore.group.children.filter(g=>g.visible)
        for(const offset of [-1.6,0,1.6]){
          const at=new Vector3(p.x-offset*p.tz,p.y+.32,p.z+offset*p.tx)
          const where=`leg ${t} · ${s} m · offset ${offset}`
          ray.set(at,new Vector3(0,1,0))
          ray.far=9
          assert(ray.intersectObjects(meshes)[0]?.distance>=3.36,'ceiling at '+where)
          ray.set(at,new Vector3(0,-1,0))
          ray.far=1.1
          assert(ray.intersectObjects(meshes).length,'floor at '+where)
          ray.set(at.add(new Vector3(0,1.9,0)),new Vector3(p.tx,0,p.tz))
          ray.far=1.4
          assert.equal(ray.intersectObjects(meshes).length,0,'obstacle at '+where)
        }
      }
    }
  }finally{bore.dispose()}
})

test('Trains through the Tapiola pocket roll on drawn rails with nothing across them',{skip:!geometryDir},()=>{
  const {data,service}=geometry([]),pocket=service.tapiola!
  const bore=createBores(data,'light')
  const {times}=pocket.duties[0],ray=new Raycaster(),down=new Vector3(0,-1,0)
  ray.far=.7
  try{
    for(const [t,from,to] of [[times[0],110,430],[times[3],50,430]] as const){
      const path=pocket.frame(pocket.duties[0],t,0).path!
      let gaps=0
      for(let s=from;s<to;s+=1.37){
        const p=path.pose(s)
        bore.update(p)
        bore.group.updateMatrixWorld(true)
        const meshes=bore.group.children.filter(g=>g.visible)
        for(const r of [-.762,.762]){
          ray.set(new Vector3(p.x-r*p.tz,p.y+.35,p.z+r*p.tx),down)
          const height=.35-(ray.intersectObjects(meshes)[0]?.distance??1)
          assert(height<.02,`something lies ${height.toFixed(2)} m above the rail at ${s.toFixed(0)} m, side ${r}`)
          // A flangeway interrupts the rail, and so does an open blade, because blades do not move.
          if(height<-.02)gaps++
        }
      }
      assert(gaps<=5,`${gaps} places without a rail`)
    }
  }finally{bore.dispose()}
})
