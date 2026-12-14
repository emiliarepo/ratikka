import test from 'node:test'
import assert from 'node:assert/strict'
import {Route,type Point,type Routes} from '../web/core/route.js'
import {Session,type JourneyGround} from '../web/core/session.js'
import {Timetable} from '../web/core/service.js'
import {createTraffic,overlaps} from '../web/traffic/index.js'
import {createClearance} from '../web/traffic/clearance.js'

const key='11-0',week='2026-12-07'
const straight=(point:(i:number)=>Point)=>new Route(key,{length:400,first:40,last:365,
  points:Array.from({length:401},(_,i)=>point(i)),speed:Array(401).fill(45),
  stops:[40,365].map(s=>({s,side:1}))})
const route=straight(i=>[i,0,0])
const routes={[key]:route}
type Edge=NonNullable<Parameters<typeof createTraffic>[0]['modes']['car']>[number]
function railSpur(x:number){
  return new Route('spur',{length:80,first:0,last:80,
    points:[[x,0,-40],[x,0,0],[x,0,40]],speed:[45,45,45],stops:[]})
}
const table=new Timetable(routes,{week,routes:{[key]:[
  {date:week,trip_id:'shared',arrivals:[100,139],departures:[100,139]}
]}})
const ground:JourneyGround={
  surface:(_x,_z,y)=>({y,kind:'street',blocked:false}),
  move(){throw Error('Unexpected walking in traffic fixture')},spawn(){return null}
},focus={x:200,z:0}
// The first car starts halfway up a shared street. Its return leg is off track.
function traffic(y=0,z=0,tracks:Routes=routes){
  const at=(x:number,d=z):Point=>[x,y,d]
  return createTraffic({version:1,modes:{car:[{w:1,v:5,p:[at(0),at(400)],
    next:[[0,[at(400),at(405,5),at(405,80),at(0,80),at(-5,5),at(0)]]]}]}},ground,tracks)
}

test('clearance uses the fleet on both approaches, independent of visibility and grade',()=>{
  const sim=traffic()
  const lead=sim.update({dt:0,focus})[0]
  assert.deepEqual(sim.update({dt:0,focus,limit:0}),[])
  for(const dir of [1,-1]){
    const t={key,s:lead.x-dir*30,speed:5*dir,flip:dir<0}
    if(dir<0)assert.equal(sim.room(t,dir),0,'head-on approach')
    else assert.ok(sim.room(t,dir)>6&&sim.room(t,dir)<10)
    const elevated=traffic(5)
    elevated.advance(0,[])
    assert.equal(elevated.room(t,dir),Infinity)
  }
})

for(const mode of ['drive','ride'] as const)for(const fps of [5,60]){
  test(mode+' follows a moving leader and clears the street at '+fps+' Hz',()=>{
    const game=new Session(routes,table,ground)
    const sim=game.roads=traffic()
    game.start({key,mode,time:95})
    const lead=sim.update({dt:0,focus})[0]
    let following=false,passed=false
    for(let i=0;i<95*fps;i++){
      game.advance(1/fps,{power:1})
      const car=sim.update({dt:0,focus})[0]
      assert.equal(car.id,lead.id)
      if(car.x<395){
        const gap=car.x-game.train.s-17-2.36
        assert.ok(gap>=2,'following gap '+gap)
        if(gap<22&&game.train.speed>2&&car.speed>2)following=true
      }
      if(game.train.s>=route.last-.1){passed=true;break}
    }
    assert.ok(following&&passed,'tram must follow and finish')
  })
}

test('a visit to the title screen cannot leave a car inside the selected cab',()=>{
  const game=new Session(routes,table,ground)
  const sim=game.roads=traffic()
  const lead=sim.update({dt:0,focus})[0]
  assert.ok(lead.x>40&&lead.x<365)
  const cab={s:lead.x,key}
  assert.equal(sim.room(cab),0)
  game.start({mode:'drive',time:95,...cab})
  assert.ok(sim.room(cab)>0)
  // A new game with the cab at the origin leaves the same actor free.
  game.mode='menu'
  game.start({mode:'drive',time:95,key})
  game.advance(.2,{power:1})
  const cars=sim.update({dt:0,focus})
  assert.equal(cars[0].id,lead.id)
  assert.ok(cars[0].x>lead.x)
  const saved=game.save()
  assert.ok(saved)
  game.start(saved)
  assert.deepEqual(sim.update({dt:0,focus}),cars)
})

test('a lazy reservation still checks the last half metre in both directions',()=>{
  let samples=0
  const clearance=createClearance(routes,[34],()=>{samples++;return []},overlaps,()=>{throw Error('Unexpected road sampling')})
  for(const dir of [1,-1]){
    const box=(d:number)=>({x:200+dir*d,y:0,z:0,tx:dir,tz:0,h:1,w:.38})
    const before=samples
    const protect=clearance.protect({key,s:200,speed:dir*8})
    assert.equal(protect(box(160)),undefined)
    assert.equal(samples,before,'distant traffic filled the sweep')
    // At 8 m/s the last sample is 88 m ahead. Only that sample's
    // 17 m nose reaches a rider centred 106 m away.
    const outside=protect(box(110)),committed=protect(box(106))
    assert.ok(outside&&committed)
    assert.ok(outside(box(55),0),'closed approach')
    assert.ok(!committed(box(55),0),'let a rider on the track leave')
    assert.ok(committed(box(0),0),'protect the present tram body')
  }
})

test('only a committed turn into the occupied approach needs extra room',()=>{
  const tram={key,s:60},rider={x:104,y:0,z:0,tx:0,tz:1,h:1,w:.38}
  const lane={x:105,y:0,z:-2.8,tx:-1,tz:0,h:2.4,w:.97}
  type Actor={p:typeof rider;prev:typeof rider;crossing:boolean;turn?:boolean}
  const cyclist={p:rider,prev:rider,crossing:true}
  const car={p:lane,prev:lane,crossing:true,turn:true}
  const clearance=createClearance<Actor,Route>(routes,[34],()=>[],overlaps,({p,turn},d)=>
    turn&&d>5?{...p,x:100,z:p.z+d-5,tx:0,tz:1}:{...p,x:p.x-d})
  const room=(...actors:Actor[])=>{
    clearance.refresh(actors)
    return clearance.room(tram)
  }
  const ordinary=room(cyclist)
  assert.ok(ordinary>0&&Number.isFinite(ordinary))
  assert.equal(room(car),Infinity)
  assert.equal(room(cyclist,{...car,crossing:false}),ordinary)
  assert.equal(room(cyclist,{...car,turn:false}),ordinary)
  const bridge={...lane,y:5}
  assert.equal(room(cyclist,{...car,p:bridge,prev:bridge}),ordinary)
  assert.ok(room(cyclist,car)<ordinary)
})

test('a stopped car on the track cannot reserve a merge through its own queue',()=>{
  // The seeded cross traffic starts at z=-4.52. The westbound pair at
  // x=4.01 and x=10.81 need it to get across before they can leave.
  const loop=(w:number,v:number,p:Point[]):Edge=>({w,v,p,next:[[w-1,[p[p.length-1],[-130,0,50],[100,0,80],p[0]]]]})
  const car=[loop(1,1,[[0,0,-186],[0,0,74]]),
    loop(2,4,[[226,0,-1],[-169,0,-1]]),loop(3,4,[[264,0,0],[-76,0,0]])]
  const spur=railSpur(11)
  const sim=createTraffic({version:1,modes:{car}},ground,{spur})
  const view=(dt:number)=>sim.update({dt,focus:{x:0,z:0}}).sort((a,b)=>a.id-b.id)
  let rows=view(0)
  const ids=rows.map(a=>a.id)
  assert.equal(ids.length,3)
  for(let i=0;i<160;i++){
    const previous=rows
    rows=view(.1)
    assert.deepEqual(rows.map(a=>a.id),ids)
    assert.ok(rows.every((p,j)=>Math.hypot(p.x-previous[j].x,p.z-previous[j].z)<=.4))
    const boxes=rows.map(a=>({...a,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:2.4,w:.97}))
    for(const [j,p] of boxes.entries())assert.ok(!boxes.slice(0,j).some(q=>overlaps(p,q)))
  }
  assert.ok(rows[0].z>5&&rows[1].x<0&&rows[2].x<0,'all three must clear the merge')
})

test('a stopped tram lets a clear parallel lane drain past an adjacent crossing',()=>{
  const lead=traffic().update({dt:0,focus})[0]
  const s=lead.x+30,spur=railSpur(s)
  const approach=(z:number,speed:number)=>{
    const sim=traffic(0,z,{...routes,spur}),tram={key,...route.pose(s),s,speed}
    const car=sim.update({dt:18,focus,trams:[tram]}).find(a=>a.id===lead.id)
    assert.ok(car)
    return car.x-s
  }
  assert.ok(approach(10,0)>10,'lane clears the parked tram')
  assert.ok(approach(0,0)<-19,'parked tram still occupies the track')
  assert.ok(approach(10,4)<0,'approaching tram retains priority')
})

test('a parked tram blocking the exit keeps the adjacent track clear',()=>{
  const lead=traffic().update({dt:0,focus})[0]
  const x=lead.x+30,spur=straight(i=>[x,0,i-200]),far=straight(i=>[x+8,0,i-200])
  const sim=traffic(0,0,{spur,[key]:far})
  const view=(dt:number,trams:NonNullable<Parameters<typeof sim.update>[0]['trams']>)=>sim.update({dt,focus,trams}).find(a=>a.id===lead.id)
  const stopped=view(18,[{key,s:200,speed:0}])
  assert.ok(stopped)
  assert.ok(stopped.speed===0&&stopped.x+2.4<x-1.75,'car entered before its exit was clear')
  const clear=view(15,[])
  assert.ok(clear&&clear.x>x+10,'car must proceed once the tram leaves')
})

// Two left turns on a shared street. The rider at x=104 must give way
// to an opposing car turning across the rails at x=100. Its approach
// clears the tram, but its turn needs the space in front of the cyclist.
for(const hz of [15,60])test('an occupied crossing leaves room for an opposing turn at '+hz+' Hz',()=>{
  const loop=(v:number,p:Point[],z:number):Edge[]=>[{w:1,v,p,next:[[0,[p[p.length-1],[p[p.length-1][0],0,z],[p[0][0],0,z],p[0]]]]}]
  const car=loop(5,[[354,0,-2.8],[102,0,-2.8],[101,0,-2.62],[100.4,0,-2.25],
    [100.1,0,-1.7],[100,0,-1.1],[100,0,10]],100)
  const cycle=loop(3,[[-280,0,0],[101,0,0],[102,0,-.08],[103,0,-.45],
    [103.6,0,-1],[103.9,0,-1.7],[104,0,-2.4],[104,0,-10]],-100)
  const game=new Session(routes,table,ground)
  const sim=game.roads=createTraffic({version:1,modes:{car,cycle}},ground,routes)
  game.start({mode:'ride',key,index:0,time:95})
  const view=()=>sim.update({dt:0,focus,limit:Infinity})
  const previous=new Map(view().map(p=>[p.id,p]))
  assert.equal(previous.size,2)
  const uid=game.controlled
  let turned=false,cleared=false
  for(let i=0;i<45*hz&&game.train.s<130;i++){
    game.advance(1/hz)
    assert.equal(game.controlled,uid)
    const tram={...game.pose,h:17,w:1.35}
    const rows=view()
    assert.equal(rows.length,2)
    const boxes=rows.map(p=>{
      const last=previous.get(p.id)
      assert.ok(last&&Math.hypot(p.x-last.x,p.z-last.z)<=5/hz+.001,'lost or moved a road user')
      previous.set(p.id,p)
      const [h,w]=p.kind==='car'?[2.4,.97]:[1,.38]
      const box={...p,tx:-Math.sin(p.yaw),tz:-Math.cos(p.yaw),h,w}
      assert.ok(!overlaps(box,tram),'tram contact')
      return box
    })
    assert.ok(!overlaps(boxes[0],boxes[1]),'road contact')
    const driver=rows.find(p=>p.kind==='car'),rider=rows.find(p=>p.kind==='cycle')
    assert.ok(driver&&rider)
    if(driver.z>0)turned=true
    if(rider.z< -2.8){
      assert.ok(turned,'cyclist cut across the opposing car')
      cleared=true
    }
  }
  assert.ok(cleared&&game.train.s>=130,'crossing stalled at '+game.train.s)
})
