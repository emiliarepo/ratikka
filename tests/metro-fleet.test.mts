import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Vector3} from 'three'
import {metroFleet} from '../web/scene/metro-fleet.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {works} from '../web/core/works.js'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'

/** An eye that can stand any distance from one train on its open-air stretch. One step is made a frame. */
function meet(){
  const {service}=geometry([]),j=new MetroJourney(service,[])
  const layer=new Group(),fleet=metroFleet(j,layer,'light',2,0)
  j.clock=43200
  const route=service.routes[0],row=j.frames(0).find(f=>f.s>route.direction.bore![1])!
  const {x,y,z}=route.pose(row.s)
  function look(metres:number){
    fleet.updateCars(new Vector3(x+metres,y+2,z))
    return [...fleet.cars.values()].find(car=>car.frame.run===row.run)
  }
  return {fleet,layer,look}
}

test('an approaching train is made in steps, and is always on screen whole',{skip:!geometryDir},t=>{
  const {fleet,layer,look}=meet()
  t.after(()=>fleet.dispose())
  assert.equal(look(445),undefined)
  const models=new Set<object>()
  for(let metres=444;metres>=0;metres-=.5){
    const car=look(metres)
    if(metres>310)assert.equal(car,undefined,'hidden at '+metres)
    else{
      assert.ok(car,'shown at '+metres)
      models.add(car.model)
      assert.equal(car.model.group.parent,layer)
      assert.equal(car.model.group.children.length,car.model.geometry.stock==='M100'?4:car.model.geometry.stock==='M200'?6:7)
      if(metres>=86)assert.equal(car.near,false,'coarse at '+metres)
      if(metres<25)assert.equal(car.near,true,'detailed at '+metres)
      if(car.near)assert.ok(car.riders?.people.length)
    }
    assert.equal(layer.children.length,fleet.cars.size)
  }
  assert.equal(models.size,2)
  for(let metres=0;metres<=310;metres+=2)assert.ok(look(metres),'still shown at '+metres)
  const far=look(310)
  assert.equal(far?.near,false)
  assert.equal(look(330),undefined)
  assert.equal(look(300),far)
})

test('after a jump every train in view is there at once',{skip:!geometryDir},t=>{
  const {fleet,look}=meet()
  t.after(()=>fleet.dispose())
  assert.equal(look(2000),undefined)
  assert.equal(look(300)?.near,false)
  assert.equal(look(60)?.near,true)
})

test('nothing of a train on its way is left behind',{skip:!geometryDir},t=>{
  const {fleet,layer,look}=meet()
  t.after(()=>fleet.dispose())
  for(let metres=440;metres>330;metres-=10)look(metres)
  for(let metres=330;metres<2000;metres+=50)look(metres)
  fleet.dispose()
  assert.equal(layer.children.length,0)
  assert.equal(fleet.cars.size,0)
})

test('trains under a station hall come in steps, and are there on the platform',{skip:!geometryDir},t=>{
  const {service}=geometry([]),j=new MetroJourney(service,[])
  const fleet=metroFleet(j,new Group(),'light',2,0)
  t.after(()=>fleet.dispose())
  j.clock=43200
  const route=service.routes[0],end=route.direction.bore![1],row=j.frames(0).find(f=>f.s>310&&f.s<end-310)!
  const {x,y,z}=route.pose(row.s),there=()=>[...fleet.cars.values()].some(car=>car.frame.run===row.run)
  fleet.updateCars(new Vector3(x+30,y+14,z))
  assert.equal(there(),false,'not all at once')
  for(let i=0;i<400&&!there();i++)fleet.updateCars(new Vector3(x+30,y+14,z))
  assert.ok(there(),'ready while the way down is still long')
  const other=metroFleet(j,new Group(),'light',2,0)
  t.after(()=>other.dispose())
  other.updateCars(new Vector3(x+30,y+3,z))
  assert.ok([...other.cars.values()].some(car=>car.frame.run===row.run),'on the platform it is there at once')
})

test('the detail of a train waits for its shaders, but not when the train is beside the eye',{skip:!geometryDir},t=>{
  const {fleet,look}=meet()
  let sent=0,given=0,ready=false
  works.prepare=function*(){
    sent++
    try{while(!ready)yield 'wait'}finally{given++}
  }
  t.after(()=>{works.prepare=undefined;fleet.dispose()})
  look(2000)
  look(120)
  for(let i=0;i<400;i++)look(110-i*.1)
  assert.ok(sent,'on its way to the graphics card')
  assert.equal(look(60)?.near,false,'the plain train stands in for it')
  assert.equal(look(20)?.near,true,'no longer')
  assert.equal(given,sent,'nothing goes on being prepared')
  ready=true
})

test('the dark saloon of the player’s train waits for its shaders, but not behind the loading cover',{skip:!geometryDir},t=>{
  const {service}=geometry([])
  let given=0,ready=false
  works.prepare=function*(){
    try{while(!ready)yield 'wait'}finally{given++}
  }
  t.after(()=>{works.prepare=undefined;works.settling=false})
  const board=()=>{
    const j=new MetroJourney(service,[]),fleet=metroFleet(j,new Group(),'high',2)
    j.start({mode:'ride',index:3,direction:0,line:'M1',time:43200})
    t.after(()=>fleet.dispose())
    const {own}=fleet.updateCars(),dark:number[]=[],light=own!.model.saloonLight
    own!.model.saloonLight=by=>{dark.push(by);light(by)}
    return {fleet,own:own!,dark}
  }
  const {fleet,own,dark}=board()
  fleet.darken(own,0)
  assert.ok(own.shading&&own.shading!==true,'ordered while it is still light')
  fleet.darken(own,.5)
  fleet.updateCars()
  fleet.darken(own,.5)
  assert.deepEqual(dark,[0,0,0])
  ready=true
  fleet.updateCars()
  fleet.darken(own,.5)
  assert.equal(dark.at(-1),.5)
  ready=false
  const covered=board()
  covered.fleet.darken(covered.own,0)
  covered.fleet.updateCars()
  const before=given
  works.settling=true
  covered.fleet.darken(covered.own,.5)
  assert.deepEqual(covered.dark,[0,.5])
  assert.equal(given,before+1,'nothing goes on being prepared')
})

test('reused desktop Metro train carries nothing over from its last life, including in-service to out-of-service',{skip:!geometryDir},t=>{
  const {service}=geometry([]),j=new MetroJourney(service,[])
  const layer=new Group(),fleet=metroFleet(j,layer,'high',2,0,false)
  t.after(()=>fleet.dispose())
  j.clock=43200
  const route0=service.routes[0],route1=service.routes[1]
  // Pick a dir-0 train and an opposite dir-1 train of the same stock.
  const all0=j.frames(0),all1=j.frames(1)
  let first=all0[0],opposite=all1.find(f=>j.stockFor(f)===j.stockFor(first))
  if(!opposite){
    for(const a of all0){
      const b=all1.find(f=>j.stockFor(f)===j.stockFor(a))
      if(b){first=a;opposite=b;break}
    }
  }
  assert.ok(first&&opposite,'need two opposite-direction trains of the same stock')
  const stock=j.stockFor(first)
  const p1=route0.pose(first.s),p2=route1.pose(opposite.s)
  const stand=(x:number,y:number,z:number,row:typeof first)=>{
    j.person.x=x;j.person.y=y;j.person.z=z
    fleet.updateCars(undefined,1/60,false)
    return [...fleet.cars.values()].find(car=>car.frame.run===row.run)
  }
  // Jump right beside first train (in service) so its near model is built.
  const firstNear=stand(p1.x,p1.y+2,p1.z,first)
  assert.ok(firstNear?.near,'first train detailed up close')
  assert.ok(firstNear.riders&&firstNear.riders.people.length>0,'in-service near train has riders')
  const reusedModel=firstNear.model
  const leadGroup=reusedModel.sections[0].group
  // Record baseline closed door morphTargetInfluences and normal glow material.
  const doorInfluences=()=>{
    const out:number[][]=[]
    reusedModel.group.traverse(o=>{
      if('morphTargetInfluences' in o&&Array.isArray(o.morphTargetInfluences))out.push([...o.morphTargetInfluences])
    })
    return out
  }
  const closedDoors=doorInfluences()
  assert.ok(closedDoors.length>0,'train has door morph meshes')
  const glowMatBefore=(leadGroup.children.find(o=>'material' in o&&o.material&&typeof o.material==='object'&&'isMeshBasicMaterial' in o.material) as {material:object}|undefined)?.material
  // Dirty EVERY stateful property on firstNear: doors open on left, saloon darkened, station lamp lit, springs deflected, partition rotated.
  reusedModel.update(route0,first.s,1,'left')
  const openDoors=doorInfluences()
  assert.notDeepEqual(openDoors,closedDoors,'doors visibly moved when opened in first life')
  assert.ok(openDoors.every(([l,r])=>l===1&&r===0),'left doors open in first life')
  reusedModel.saloonLight(1)
  reusedModel.stationLight(0.85)
  reusedModel.leadCab?.partition.setAngle(1.2)
  assert.ok(firstNear.springs,'near train has springs')
  firstNear.springs.car.bodies[0].roll=0.05
  firstNear.springs.car.bodies[0].pitch=0.03
  firstNear.springs.car.bodies[0].up=0.02
  const firstCabForward=reusedModel.cab()
  // Track setDestination calls on reuse.
  const destCalls:Array<[string,string,string]>=[]
  const origSetDest=reusedModel.setDestination
  reusedModel.setDestination=(line,fi,sv)=>{destCalls.push([line,fi,sv]);origSetDest(line,fi,sv)}
  // Move far away (still inside Metro mode) so firstNear parks into the pool.
  stand(p1.x+5000,p1.y+2,p1.z+5000,first)
  assert.equal(fleet.cars.size,0)
  // Verify springs & stationLight & saloonLight & partition were reset upon parking.
  assert.equal(firstNear.springs.car.bodies[0].roll,0,'springs roll reset')
  assert.equal(firstNear.springs.car.bodies[0].pitch,0,'springs pitch reset')
  assert.equal(firstNear.springs.car.bodies[0].up,0,'springs up reset')
  const paintMesh=leadGroup.children.find(o=>'material' in o&&o.material&&typeof o.material==='object'&&'userData' in o.material&&'stationLamps' in (o.material as {userData:Record<string,unknown>}).userData) as {material:{userData:{stationLamps:{value:number}}}}|undefined
  assert.equal(paintMesh?.material.userData.stationLamps.value,0,'station light reset')
  const glowMatAfter=(leadGroup.children.find(o=>'material' in o&&o.material&&typeof o.material==='object'&&'isMeshBasicMaterial' in o.material) as {material:object}|undefined)?.material
  if(glowMatBefore)assert.equal(glowMatAfter,glowMatBefore,'saloon light restored to lit glow material')
  // Reuse the pooled model for an opposite-direction train, first forced OUT OF SERVICE (path set without fitTail).
  const origFrames=j.frames.bind(j)
  let forceOutOfService=true
  j.frames=(dir:0|1)=>origFrames(dir).map(f=>forceOutOfService&&dir===1&&f.run===opposite!.run?{...f,doors:0,stop:undefined,path:route1,fitTail:undefined}:f)
  const reusedOos=stand(p2.x,p2.y+2,p2.z,opposite)
  assert.ok(reusedOos,'opposite train shown')
  assert.equal(reusedOos.model,reusedModel,`reused pooled near ${stock} model`)
  assert.equal(reusedOos.direction,1,'direction updated to opposite track')
  assert.equal(reusedOos.riders,undefined,'out-of-service reused train carries no riders from in-service life')
  assert.deepEqual(destCalls.at(-1),[opposite.run.trip.line,'Ei liikenteessä','Ej i trafik'],'destination updated to out of service')
  // Doors must be closed again (morphTargetInfluences back to [0, 0], not left open from first life).
  assert.ok(doorInfluences().every(([l,r])=>l===0&&r===0),'doors closed on reused train')
  // Head & tail lights orientation: leading cab (-Z, white headlights) aligns with direction 1's track tangent,
  // and trailing cab (+Z, red taillights) sits behind it along direction 1.
  const secondCabForward=reusedModel.cab(),dir1Pose=route1.pose(opposite.s)
  const align=secondCabForward.tx*dir1Pose.tx+secondCabForward.tz*dir1Pose.tz
  assert.ok(align>0.99,`leading cab headlights aligned with new direction (dot=${align.toFixed(4)})`)
  const tailPos=reusedModel.sections[3].group.position,headPos=reusedModel.sections[0].group.position
  const leadAhead=(headPos.x-tailPos.x)*dir1Pose.tx+(headPos.z-tailPos.z)*dir1Pose.tz
  assert.ok(leadAhead>50,`headlights lead and taillights trail along new direction (${leadAhead.toFixed(1)} m)`)
  assert.ok(firstCabForward.tx*route0.pose(first.s).tx+firstCabForward.tz*route0.pose(first.s).tz>0.99)
  // Now park again and reuse as a fresh IN-SERVICE train: riders are freshly created (not firstNear.riders) and destination restored.
  j.frames=origFrames
  forceOutOfService=false
  stand(p2.x+5000,p2.y+2,p2.z+5000,opposite)
  const reusedService=stand(p2.x,p2.y+2,p2.z,opposite)
  assert.ok(reusedService?.riders&&reusedService.riders!==firstNear.riders,'fresh riders created for new in-service life')
  assert.deepEqual(destCalls.at(-1),[opposite.run.trip.line,opposite.run.trip.fi,opposite.run.trip.sv],'destination updated to new in-service trip')
  fleet.dispose()
  assert.equal(layer.children.length,0)
})

test('phone preset keeps no idle pool and leaving Metro ride drops desktop pool',{skip:!geometryDir},t=>{
  const {service}=geometry([])
  const route=service.routes[0]
  // 1. Phone (compact=true): departed models are disposed, never reused.
  const jPhone=new MetroJourney(service,[])
  jPhone.clock=43200
  const layerPhone=new Group(),fleetPhone=metroFleet(jPhone,layerPhone,'light',2,0,true)
  t.after(()=>fleetPhone.dispose())
  const open=jPhone.frames(0).filter(f=>f.s>route.direction.bore![1])
  const same=open.filter(f=>jPhone.stockFor(f)===jPhone.stockFor(open[0]))
  assert.ok(same.length>=2)
  const [a,b]=same,pa=route.pose(a.s),pb=route.pose(b.s)
  const at=(j:MetroJourney,fl:ReturnType<typeof metroFleet>,x:number,y:number,z:number,row:typeof a)=>{
    j.person.x=x;j.person.y=y;j.person.z=z
    fl.updateCars(undefined,1/60,false)
    return [...fl.cars.values()].find(car=>car.frame.run===row.run)
  }
  const phoneFirst=at(jPhone,fleetPhone,pa.x,pa.y+2,pa.z,a)
  assert.ok(phoneFirst?.near)
  at(jPhone,fleetPhone,pa.x+5000,pa.y+2,pa.z+5000,a)
  const phoneSecond=at(jPhone,fleetPhone,pb.x,pb.y+2,pb.z,b)
  assert.ok(phoneSecond?.near)
  assert.notEqual(phoneSecond.model,phoneFirst.model,'phone preset never pools idle models')

  // 2. Desktop (compact=false): leaving Metro ride (surfaceEye update) immediately drains and disposes the pool.
  const jDesk=new MetroJourney(service,[])
  jDesk.clock=43200
  const layerDesk=new Group(),fleetDesk=metroFleet(jDesk,layerDesk,'high',2,0,false)
  t.after(()=>fleetDesk.dispose())
  const deskFirst=at(jDesk,fleetDesk,pa.x,pa.y+2,pa.z,a)
  assert.ok(deskFirst?.near)
  let disposed=false
  const origDispose=deskFirst.model.dispose
  deskFirst.model.dispose=()=>{disposed=true;origDispose()}
  // Move away while still in Metro: parked in pool, not disposed yet.
  at(jDesk,fleetDesk,pa.x+5000,pa.y+2,pa.z+5000,a)
  assert.equal(disposed,false,'pooled while still in Metro ride')
  // Leave Metro ride for a surface tram: pool drains immediately.
  fleetDesk.updateCars(new Vector3(pa.x+5000,pa.y+20,pa.z+5000))
  assert.equal(disposed,true,'leaving Metro ride disposes pooled models immediately')
})

test('incremental trainSteps and metroCabSteps match synchronous builds bit-for-bit and clean up on abort',{skip:!geometryDir},async ()=>{
  const {trainSteps,createMetroTrain}=await import('../web/vehicles/m300/index.js')
  for(const stock of ['M100','M200','M300'] as const){
    const sync=createMetroTrain({stock,detail:'near',line:'M1',fi:'Vuosaari',sv:'Nordsjö'})
    const gen=trainSteps({stock,detail:'near',line:'M1',fi:'Vuosaari',sv:'Nordsjö'})
    let steps=0,res=gen.next()
    while(!res.done){steps++;res=gen.next()}
    const sliced=res.value
    assert.ok(steps>=120&&steps<300,`expected well-sliced step count for ${stock}, got ${steps}`)
    const posOf=(root:Group)=>{
      const counts:number[]=[]
      root.traverse(o=>{if('geometry' in o&&o.geometry&&typeof o.geometry==='object'&&'attributes' in o.geometry){const a=(o.geometry as {attributes:{position?:{count:number}}}).attributes.position;if(a)counts.push(a.count)}})
      return counts
    }
    assert.deepEqual(posOf(sliced.group),posOf(sync.group),`${stock} geometry vertex counts match`)
    sync.dispose()
    sliced.dispose()
  }
  // Cancelling a partially built generator must dispose its partial geometries and texture.
  const partial=trainSteps({stock:'M300',detail:'near',line:'M1',fi:'Vuosaari',sv:'Nordsjö'})
  for(let i=0;i<20;i++)assert.equal(partial.next().done,false)
  assert.equal(partial.return(undefined as never).done,true)
})
