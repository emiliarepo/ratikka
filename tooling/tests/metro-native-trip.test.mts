import {PerspectiveCamera} from 'three'
import {Lens} from '../web/view/lens.js'
import {Session} from '../web/core/session.js'
import {DutyTable} from '../web/core/duties.js'
import {startNativeDoorEye} from '../web/metro/access/native-door-eye.js'
import {M300_DOORS,createM300} from '../web/metro/m300/index.js'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {metroService} from '../web/metro/service.js'
import {MetroJourney} from '../web/metro/journey.js'
import {MetroClient} from '../web/metro/client.js'
import {releasedMetroFiles} from '../web/metro/east-access/release.js'
import {activateReleasedEast} from '../web/metro/east-access/contract.js'

const archive=process.env.RATIKKA_METRO_PRIVATE_PACK
const source='1000103',target='1000107',offset=-11.055
const runId='2026-12-17/31M1_20261214_To_1_1133'
async function setup(){
  assert(archive)
  const raw=(name:string)=>readFileSync(join(archive,name==='release.json'?name:'city/'+name))
  const revision=createHash('sha256').update(raw('release.json')).digest('hex')
  assert.equal(revision,'94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7')
  const app=JSON.parse(String(raw('metro-world.rc'))).core.appSourceSha256
  const files=await releasedMetroFiles(revision,app,async n=>Uint8Array.from(raw(n)).buffer)
  assert(files)
  const service=metroService(await activateReleasedEast(files)),route=service.routes[0]
  const i=route.stops.findIndex(x=>x.station===source),k=route.stops.findIndex(x=>x.station===target)
  const {run,offset:clockOffset,depart}=route.next(i,302445)!
  assert.equal(run.id,runId)
  assert.deepEqual(route.stops.slice(i,k+1).map(x=>x.station),['1000103','1000104','1000105','1000106','1000107'])
  const boardingTime=depart-4,frame=route.sample(run,boardingTime,clockOffset)
  assert.equal(frame.stop,i);assert.equal(frame.speed,0);assert.equal(frame.doors,1)
  const landing=(index:number,s:number)=>{
    const p=route.pose(s+offset),side=route.stops[index].side==='left'?1:-1
    return {x:p.x+2.86*side*p.tz,y:route.stations[index].platform[0][1],z:p.z-2.86*side*p.tx}
  }
  const j=new MetroJourney(service,[])
  j.start({mode:'walk',direction:0,index:i,time:boardingTime})
  Object.assign(j.person,landing(i,frame.s))
  return {j,service,route,run,clockOffset,depart,frame,i,k,landing}
}

test('physical Central→Kalasatama keeps the actual open train door through the entire scheduled M1 journey', {skip:!archive},async()=>{
  const {j,service,k,landing}=await setup()
  assert(j.canBoard(true))
  assert(j.board(true))
  assert.equal(j.service,service);assert.equal(j.nativeRideDoor?.door,offset);assert.equal(j.nativeRideDoor?.runId,runId)
  assert(!j.takeOver());assert.equal(j.save(),null)
  const played=j.clock,phases=new Set<number>()
  let moving=0, prior=j.train!.s
  for(let t=0;t<6500;t++){
    j.advance(.08,{})
    const f=j.train!
    if(f.speed>0)moving++
    if(f.stop!==undefined)phases.add(f.stop)
    assert.equal(f.run.id,runId)
    assert(f.s>=prior-1e-5)
    prior=f.s
    if(f.stop===k&&f.doors>.95)break
  }
  assert(moving>2000);assert.equal(j.station.id,target)
  assert.deepEqual([...phases],[7,8,9,10,11])
  assert(j.clock-played>350)
  const foot=landing(k,j.train!.s),time=j.clock
  assert(j.alight())
  assert.equal(j.nativeRideDoor,undefined)
  assert.equal(j.direction,0);assert.equal(j.clock,time);assert.equal(j.station.id,target)
  assert.equal(j.person.x,foot.x);assert.equal(j.person.y,foot.y);assert.equal(j.person.z,foot.z)
})

test('physical alight refuses wrong consist or blocked same door and samples the actual frame, not the decorative generic berth', {skip:!archive},async()=>{
  const {j,route,run,clockOffset,k,landing}=await setup()
  assert(j.board(true))
  const frame=route.sample(run,run.calls[k].depart+clockOffset-4,clockOffset)
  assert.equal(frame.stop,k)
  const start={...j.person},oldTime=j.clock
  j.train={...frame,offset:clockOffset+1}
  assert(!j.alight());assert.deepEqual(j.person,start);assert.equal(j.clock,oldTime)
  j.train={...frame,path:{pose(s){const p=route.pose(s);return {...p,x:p.x+900,z:p.z-900}}}}
  assert(!j.alight());assert.deepEqual(j.person,start)
  j.train={...frame,path:{pose(s){const p=route.pose(s);return {...p,y:p.y+1.20}}}}
  assert(!j.alight());assert.deepEqual(j.person,start)
  assert.equal(route.stops[k].side,'right')
  const p=landing(k,frame.s)
  j.train={...frame,path:{pose(s){const v=route.pose(s);return {...v,x:v.x+.04,z:v.z+.04}}}}
  assert(j.alight())
  assert(Math.abs(j.person.x-p.x-.04)<1e-9);assert(Math.abs(j.person.z-p.z-.04)<1e-9)
})

test('the same ordinary legacy board and alight API makes no native authority or new save format', {skip:!archive},async()=>{
  const {j,route,run,clockOffset,k}=await setup()
  assert(j.board());assert.equal(j.nativeRideDoor,undefined)
  assert(j.save()?.train)
  j.train=route.sample(run,run.calls[k].depart+clockOffset-4,clockOffset)
  assert(j.alight());assert.equal(j.nativeRideDoor,undefined)
})


test('a periodic checkpoint on the source-owned Central platform cannot write a detached Metro room',()=>{
  const origin={entrance:'n189437356'},destination={entrance:'n1721173720'}
  let calls=0
  const legacy={kind:'metro',mode:'walk',station:source}
  const client=Object.assign(Object.create(MetroClient.prototype),{
    nativeCentralStreet:origin,world:{journey:{save(){calls++;return legacy}}},
    nativePassengerOwners(door:unknown){return door===origin?{origin,destination}:undefined},
    app:{stage:{}},
  }) as MetroClient
  assert.equal(client.save(),null);assert.equal(calls,0)
  Object.assign(client,{nativeCentralStreet:{entrance:'n189437356'}})
  assert.equal(client.save(),legacy);assert.equal(calls,1)
  Object.assign(client,{nativeCentralStreet:undefined,nativePassengerTrip:{origin,destination}})
  assert.equal(client.save(),null);assert.equal(calls,1)
  Object.assign(client,{nativePassengerTrip:undefined,sourceNativeWalk:'kala-a'})
  assert.equal(client.save(),null);assert.equal(calls,1)
})


test('actual M1 exit blends to Kalasatama H0027 and starts Stage walking at that floor rather than the original −22 m Central floor',
  {skip:!archive},async t=>{
    for(const [key,value] of Object.entries({innerWidth:1320,innerHeight:820})){
      Object.defineProperty(globalThis,key,{value,configurable:true})
      t.after(()=>Reflect.deleteProperty(globalThis,key))
    }
    const {route,i,k,run,frame,clockOffset,landing}=await setup()
    const before=landing(i,frame.s),at=route.sample(run,run.calls[k].depart+clockOffset-4,clockOffset)
    const after=landing(k,at.s)
    assert.equal(before.y,-22)
    assert.equal(after.y,13.3)
    const model=createM300({detail:'far'})
    t.after(()=>model.dispose())
    model.update(at.path??route,at.s,at.doors,'right')
    const inside=model.passengerDoorEye(M300_DOORS.indexOf(offset))
    const simulate=(fps:number,sync:boolean)=>{
      const stageEye=new PerspectiveCamera(66,1320/820,.14,35000),roomEye=stageEye.clone()
      const player=new Session({},new DutyTable({},{week:'2026-12-14',routes:{}},{}))
      const settings={fov:66,touch:false,reduced:false}
      player.mode='walk';player.view='walk'
      const bearing=3.134014, pitch=-.048
      player.walker={...before,bearing,pitch}
      const lens=new Lens(stageEye,{surface:(x,z)=>({x,y:after.y,z,blocked:false,kind:'street',tile:'0_0'})})
      const dt=1/fps
      lens.update(player,{player:null},dt,settings,{})
      assert.equal(lens.smoothY,before.y)
      const sceneCamera=stageEye
      stageEye.position.set(inside.x,inside.y,inside.z)
      stageEye.rotation.set(pitch,-bearing,0,'YXZ')
      const target=roomEye.clone()
      target.position.set(after.x,after.y+1.66,after.z)
      target.rotation.copy(stageEye.rotation)
      player.walker={...after,bearing,pitch}
      const movement=startNativeDoorEye(stageEye,target)
      assert(movement)
      for(let t=0;t<1000;t++){
        roomEye.copy(target,false)
        const done=movement.step(roomEye,dt)
        stageEye.copy(roomEye,false)
        if(sync)lens.adoptSharedWalkFloor(player.walker)
        if(done)break
      }
      assert.equal(stageEye,sceneCamera)
      const previous=stageEye.position.clone(),q=stageEye.quaternion.clone(),fov=stageEye.fov
      lens.update(player,{player:null},dt,settings,{})
      assert(stageEye.quaternion.angleTo(q)<1e-6)
      assert.equal(stageEye.fov,fov)
      return stageEye.position.distanceTo(previous)
    }
    const previousBug=simulate(60,false)
    assert(previousBug>26&&previousBug<28,String(previousBug))
    for(const fps of [15,30,60,120]){
      const fixed=simulate(fps,true)
      assert(fixed<.004,String(fixed))
    }
  })
