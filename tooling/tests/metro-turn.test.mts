import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {createBores} from '../web/metro/bore/index.js'
import {MetroJourney} from '../web/metro/journey.js'
import {Dispatch} from '../web/metro/dispatch.js'
import {shift,week} from '../web/metro/service.js'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'

test('A held M2 occupies one path through both switches, even after Continue', {skip:!geometryDir},()=>{
  const {service}=geometry([]),pocket=service.tapiola!
  const [east,west]=service.routes,last=west.stops.length-1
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
  for(let n=0;n<2400&&j.train!.stop!==index+1;n++)j.advance(.1,{power:1})
  assert.equal(j.train!.stop,index+1)
  assert.equal(j.train!.s,west.stops[index+1].s)
  assert(j.toggleDoors())
  j.advance(90,{brake:1})
  assert(!j.reverse())
  assert(j.toggleDoors())
  j.advance(2,{brake:1})
  assert(j.reverse())
  const pose=()=>{
    const f=j.train!
    return (f.path??j.route).pose(f.s)
  }
  function resume(){
    const save=j.save()
    assert(save)
    const fresh=new MetroJourney(service,[])
    assert(fresh.restore(JSON.parse(JSON.stringify(save)),true))
    assert.deepEqual(fresh.save(),save)
    j=fresh
  }
  let changed=false,waited=0
  for(let step=0;j.turning&&step<18000;step++){
    const p=pose(),clock=j.clock
    j.advance(.1,{power:1})
    if(j.canChangeCab){
      if(!waited)resume()
      waited++
      if(waited===4000){
        assert(j.reverse())
        assert(!j.reverse())
        assert(!j.toggleDoors())
        assert.equal(j.direction,0)
        changed=true
        resume()
      }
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

test('Tapiola switch clearances include both edges of an M300 on approach, turnaround and departure',{skip:!geometryDir},()=>{
  const {data,service}=geometry([]),pocket=service.tapiola!
  const bore=createBores(data.directions,data.stations,'light',data.tapiolaPocket)
  const {times}=pocket.duties[0],ray=new Raycaster()
  try{
    bore.group.updateMatrixWorld(true)
    for(const [t,marks] of [
      [times[0],[107,149,179,197,214,258,335,395,442,484]],
      [times[3],[-42,0,45,103,170,195,225,249,262,349]],
    ] as const){
      const path=pocket.frame(pocket.duties[0],t,0).path!
      for(const s of marks){
        const p=path.pose(s)
        bore.update(p)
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
