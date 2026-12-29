import test from 'node:test'
import assert from 'node:assert/strict'
import {Cab} from '../web/travel/drive.js'
import {drive,Separation,type RoadRoom,type RoadTram} from '../web/travel/separation.js'
import {Route,type Point,type Routes} from '../web/core/route.js'
import {Session,type JourneyGround} from '../web/travel/session.js'
import {Timetable} from '../web/travel/service.js'
import {createTraffic,overlaps} from '../web/life/traffic/index.js'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {loadTiles,openRegion} from '../qa/region.mjs'
import {load} from '../qa/flow_sweep.mjs'
import {bodySections} from '../web/travel/duties.js'
import {lengths} from '../web/vehicles/saloon/layout.js'
import {createClearance,trainBody} from '../web/life/traffic/clearance.js'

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
  type Actor={p:typeof rider;prev:typeof rider;crossing:boolean;lease?:number;turn?:boolean}
  const cyclist={p:rider,prev:rider,crossing:true}
  const car={p:lane,prev:lane,crossing:true,lease:12,turn:true}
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
  assert.equal(room(cyclist,{...car,lease:0}),ordinary)
  assert.equal(clearance.blocker(tram),cyclist)
  const onTrack={...lane,z:0}
  const stopped={...car,p:onTrack,prev:onTrack,lease:0}
  assert.ok(room(stopped)<ordinary)
  assert.equal(clearance.blocker(tram),stopped)
  assert.equal(room(cyclist,{...car,turn:false}),ordinary)
  const bridge={...lane,y:5}
  assert.equal(room(cyclist,{...car,p:bridge,prev:bridge}),ordinary)
  assert.ok(room(cyclist,car)<ordinary)
})

test('a stopped car on the track cannot reserve a merge through its own queue',()=>{
  // The cross traffic starts at z=-4.52. The westbound pair at
  // x=4.01 and x=10.81 need it to get across before they can leave.
  const loop=(w:number,v:number,p:Point[]):Edge=>({w,v,p,next:[[w-1,[p[p.length-1],[-130,0,50],[100,0,80],p[0]]]]})
  const car=[loop(1,1,[[0,0,-186],[0,0,74]]),
    loop(2,3.9,[[226,0,-1],[-169,0,-1]]),loop(3,3.9,[[264,0,0],[-76,0,0]])]
  const spur=railSpur(11)
  const sim=createTraffic({version:1,modes:{car}},ground,{spur},[
    {id:12000001,kind:'car',edge:0,s:181.475335,speed:.587196},
    {id:12000003,kind:'car',edge:1,s:221.994716,speed:2.728473},
    {id:12000006,kind:'car',edge:2,s:253.19024,speed:2.320183}])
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

test('parking with open doors releases the departure lane and the crossing behind it',()=>{
  const p:Point[]=[[400,0,2.8],[145,0,2.8],[140,0,0],[120,0,4],[0,0,4]]
  const road:Edge={p,v:5,w:1,next:[[0,[p[4],[0,0,80],[400,0,80],p[0]]]]}
  const cross=straight(i=>[147,0,i-200])
  const serving={key,s:100,uid:'own',speed:0,doors:1}
  const parked={...serving,parked:true}
  const waiting={key:'cross',s:181.5,uid:'other',speed:0}
  for(const inherit of [false,true]){
    const sim=createTraffic({version:1,modes:{car:[road]}},ground,{...routes,cross})
    sim.advance(30,[inherit?serving:parked])
    for(let i=0;i<300;i++){
      sim.room.claim(waiting,1)
      sim.advance(.1,[parked,waiting])
    }
    assert.ok(sim.room(waiting)>0)
    assert.equal(sim.room.yielding(waiting),false)
    const car=sim.inspect(focus,300).find(a=>a.id===12000001)
    assert.ok(car&&car.x<140,'car should clear the parked cab and the crossing')
  }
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

type Start=NonNullable<Parameters<typeof createTraffic>[3]>[number]
function permutations<T>(items:readonly T[]):T[][]{
  return items.length===0?[[]]:items.flatMap((first,j)=>
    permutations(items.filter((_,k)=>k!==j)).map(rest=>[first,...rest]))
}

interface Approach {
  s?:number
  kind:Start['kind']
  path:Point[]
  speed:number
  cleared:(p:{x:number;z:number})=>boolean
}

// Replay the same approaches in every input order. Compare all interpolated
// frames, including stopped actors, rather than only the departure order.
function junction(approaches:Approach[],seconds:number,tracks:Routes={}){
  const modes:Record<Start['kind'],Edge[]>={car:[],cycle:[],bus:[]}
  const starts=approaches.map(({kind,path,speed,s=0},i)=>{
    const edge=modes[kind].length
    modes[kind].push({w:i+1,v:5,p:path,next:[[edge,[path.at(-1)!,[170,0,170],path[0]]]]})
    return {kind,edge,s,id:i+1,speed}
  })
  let reference:number[][]|undefined
  for(const order of permutations(starts)){
    const sim=createTraffic({version:1,modes},ground,tracks,order)
    const trace:number[][]=[]
    const passed=new Set<number>()
    const focus={x:0,z:0}
    const view=(dt:number)=>sim.update({dt,focus}).sort((a,b)=>a.id-b.id)
    let previous=view(0)
    for(let i=0;i<seconds*30;i++){
      const rows=view(1/30)
      assert.equal(rows.length,starts.length)
      trace.push(rows.flatMap(p=>[p.id,p.x,p.z,p.speed,p.yaw]))
      const bodies=rows.map(({kind,x,y,z,yaw,id},j)=>{
        assert.equal(id,j+1)
        assert.ok(Math.hypot(x-previous[j].x,z-previous[j].z)<=5/30+1e-6,'jump '+id)
        if(approaches[j].cleared({x,z}))passed.add(id)
        const [h,w]={car:[2.4,.97],bus:[6,1.28],cycle:[1,.38]}[kind]
        return {x,y,z,tx:-Math.sin(yaw),tz:-Math.cos(yaw),h,w}
      })
      for(const [j,p] of bodies.entries())for(const q of bodies.slice(0,j))assert.ok(!overlaps(p,q,.2),'junction contact')
      previous=rows
    }
    assert.equal(passed.size,starts.length,JSON.stringify(sim.inspect(focus,150)))
    if(reference)assert.deepEqual(trace,reference)
    else reference=trace
  }
}

test('four competing approaches clear the junction in all 24 orders',()=>{
  junction([
    {kind:'car',speed:3,path:[[-12,0,2],[140,0,2]],cleared:p=>p.x>8},
    {kind:'car',speed:3,path:[[12,0,-2],[-140,0,-2]],cleared:p=>p.x< -8},
    {kind:'car',speed:3,path:[[-2,0,-12],[-2,0,140]],cleared:p=>p.z>8},
    {kind:'car',speed:3,path:[[2,0,12],[2,0,-140]],cleared:p=>p.z< -8}
  ],15)
})

test('a bus turns across a cycleway and merges behind a leader in all six orders',()=>{
  junction([
    {kind:'bus',speed:4,path:[[0,0,-22],[0,0,-9],[.6,0,-6],[2.5,0,-3],[6,0,-.6],[9,0,0],[140,0,0]],cleared:p=>p.x>15},
    {kind:'car',speed:2,path:[[-16,0,0],[140,0,0]],cleared:p=>p.x>14},
    {kind:'cycle',speed:4,path:[[17,0,-4],[-140,0,-4]],cleared:p=>p.x< -10}
  ],20)
})

test('a third car at a merge cannot draw two waiting drivers into each other',()=>{
  // The short turn and through approach at the Fredrikinkatu queue.
  const exit:Point=[-500.8,0,618.4]
  const lane=(...points:Point[]):Point[]=>[...points,exit,[-600,0,686]].map(([x,,z])=>[x+495,0,z-617])
  junction([
    {kind:'car',speed:3,path:lane([-490.92,0,622.33],[-495.06,0,616.98],[-495.62,0,616.49],
      [-496.27,0,616.3],[-496.99,0,616.34],[-497.75,0,616.58],[-498.54,0,616.95],[-499.33,0,617.41]),cleared:p=>p.x< -10},
    {kind:'car',speed:1.5,path:lane([-492.85,0,612.96],[-494.23,0,613.9]),cleared:p=>p.x< -10},
    {kind:'car',speed:1,path:lane([-498.8,0,617.03]),cleared:p=>p.x< -10}
  ],15)
})

test('the articulated nose and tail protect a rider outside the tangent on an 18 m bend',()=>{
  const bend=new Route(key,{length:160,first:20,last:140,stops:[],speed:Array(161).fill(20),
    points:Array.from({length:161},(_,i)=>{
      const angle=(i-80)/18
      return [18*Math.sin(angle),0,18-18*Math.cos(angle)]
    })})
  const tram={key,s:80,speed:0}
  for(const x of [-11,11]){
    const p:Point[]=[[x,0,4.7],[x,0,100]]
    const sim=createTraffic({version:1,modes:{cycle:[{w:1,v:4,p,next:[[0,[p[1],[50,0,0],p[0]]]]}]}},
      ground,{[key]:bend},[{kind:'cycle',id:1,edge:0,s:0,speed:3}])
    const rider=sim.update({dt:0,focus:{x,z:4.7}})[0]
    assert.ok(!overlaps({...rider,h:1,w:.38,tx:0,tz:1},{...bend.pose(80),h:17,w:1.35}))
    for(const dir of [-1,1])assert.equal(sim.room({...tram,flip:dir<0},dir),0)
    sim.advance(6,[])
    assert.ok(sim.room(tram)>0)
  }
})

test('a bus keeps its rear outside a double track until the exit opens, in both queue orders',()=>{
  const spur=straight(i=>[0,0,i-200]),far=straight(i=>[9,0,i-200])
  const p:Point[]=[[-45,0,0],[150,0,0]]
  const road:Edge={w:1,v:5,p,next:[[0,[p[1],[120,0,85],p[0]]]]}
  const starts:Start[]=[{kind:'bus',id:1,edge:0,s:18,speed:4},{kind:'car',id:2,edge:0,s:4,speed:5}]
  for(const order of permutations(starts)){
    const sim=createTraffic({version:1,modes:{bus:[road],car:[road]}},ground,{spur,[key]:far},order)
    for(let i=0;i<300;i++){
      const rows=sim.update({dt:.1,focus:{x:0,z:0},trams:i<120?[{key,s:200,speed:0}]:[]})
      const bus=rows.find(p=>p.id===1),car=rows.find(p=>p.id===2)
      assert.ok(bus&&car)
      assert.ok(bus.x-car.x>8.4)
      if(i<120)assert.ok(bus.x+6< -1.75)
      if(i===299)assert.ok(car.x>15)
    }
  }
})

test('a cycle of four occupied exits unwinds in every arrival order',()=>{
  junction([
    {kind:'car',speed:2,path:[[-10,0,-7],[140,0,-7]],cleared:p=>p.x>14},
    {kind:'car',speed:2,path:[[7,0,-10],[7,0,140]],cleared:p=>p.z>14},
    {kind:'car',speed:2,path:[[10,0,7],[-140,0,7]],cleared:p=>p.x< -14},
    {kind:'car',speed:2,path:[[-7,0,10],[-7,0,-140]],cleared:p=>p.z< -14}
  ],12)
})

test('a waiting rider gets a turn before the moving convoy runs out',()=>{
  const edge=(a:Point,b:Point):Edge=>({w:1,v:5,p:[a,b],next:[[0,[b,[100,0,100],a]]]})
  const modes={car:[edge([-120,0,0],[150,0,0])],cycle:[edge([0,0,-12],[0,0,150])]}
  const start:Start[]=[{kind:'cycle',id:10,edge:0,s:0,speed:2}]
  for(let i=0;i<8;i++)start.push({kind:'car',id:i+1,edge:0,s:110-i*12,speed:5})
  for(const order of [start,start.slice().reverse()]){
    const sim=createTraffic({version:1,modes},ground,{},order)
    let crossed=false
    for(let i=0;i<150;i++){
      const rows=sim.update({dt:.1,focus:{x:0,z:0}})
      const rider=rows.find(p=>p.kind==='cycle')
      assert.ok(rider)
      if(rider.z>4){
        assert.ok(rows.some(p=>p.kind==='car'&&p.x< -10))
        crossed=true
        break
      }
      for(const car of rows)if(car.kind==='car')assert.ok(Math.abs(car.x)>2.78||Math.abs(rider.z)>1.97)
    }
    assert.ok(crossed)
  }
})

test('the queue behind a scheduled tram inherits its movement and open-door wait',()=>{
  const lane=straight(i=>[i-200,0,0]),cross=straight(i=>[0,0,i-200])
  const p:Point[]=[[-80,0,0],[150,0,0]]
  const road:Edge={w:1,v:5,p,next:[[0,[p[1],[120,0,85],p[0]]]]}
  const starts:Start[]=[{kind:'car',id:1,edge:0,s:60,speed:4},{kind:'car',id:2,edge:0,s:48,speed:4}]
  for(const order of permutations(starts)){
    const sim=createTraffic({version:1,modes:{car:[road]}},ground,{lane,cross},order)
    const stop={key:'cross',s:200,speed:0,doors:1}
    sim.advance(12,[stop])
    const rear=sim.inspect({x:0,z:0},60).find(p=>p.id===2)
    assert.ok(rear)
    assert.equal(rear.blockedBy,1)
    const behind={key:'lane',s:200+rear.x-20}
    assert.equal(sim.room(behind),0)
    assert.equal(sim.blocker(behind),2)
    assert.equal(sim.room.yielding(behind),true)
    sim.advance(.1,[{...stop,doors:0}])
    assert.equal(sim.room.yielding(behind),false)
    sim.advance(.1,[{...stop,doors:0,speed:.6}])
    assert.equal(sim.room.yielding(behind),true)
    sim.advance(10,[])
    assert.ok(sim.room(behind)>15)
  }
})

test('a bus turning into a long opposing lane waits at the entrance until the tram passes',()=>{
  const p:Point[]=[[210,0,-28],[210,0,-8],[209,0,-4],[206,0,-1],[202,0,0],[114,0,0],
    [110,0,1],[107,0,4],[106,0,8],[106,0,140]]
  const bus:Edge={w:1,v:5,p,next:[[0,[p.at(-1)!,[235,0,120],p[0]]]]}
  const sim=createTraffic({version:1,modes:{bus:[bus]}},ground,routes,[{kind:'bus',id:1,edge:0,s:0,speed:5}])
  let s=60,entered=false
  for(let i=0;i<600;i++){
    const t={key,s,speed:6}
    const row=sim.update({dt:.1,focus,trams:[t]})[0]
    assert.ok(row)
    if(s<220)assert.ok(row.z< -7)
    if(row.x<180)entered=true
    assert.ok(!overlaps({...row,tx:-Math.sin(row.yaw),tz:-Math.cos(row.yaw),h:6,w:1.28},{...route.pose(s),h:17,w:1.35}))
    s+=Math.min(.6,sim.room(t))
  }
  assert.ok(entered&&s>330)
})

for(const berth of [true,false])test('an opposed turn stays clear '+(berth?'at':'before')+' the Kaivopuisto berth',()=>{
  // The inside bend on 3-1 at s=8317.27, reduced to five-metre samples.
  const points:Point[]=[
    [449.78,0,1169.48],[454.42,0,1167.61],[459.06,0,1165.74],[463.69,0,1163.87],
    [468.34,0,1162.04],[473,0,1160.22],[477.65,0,1158.36],[482.28,0,1156.48],
    [486.91,0,1154.59],[491.53,0,1152.69],[496.16,0,1150.8],[500.79,0,1148.9],
    [505.35,0,1146.87],[509.79,0,1144.57],[513.89,0,1141.72],[517.35,0,1138.13],
    [519.94,0,1133.86],[521.77,0,1129.21],[523.2,0,1124.42],[524.6,0,1119.62],
    [526,0,1114.82],[527.4,0,1110.02],[528.79,0,1105.22],[530.19,0,1100.42]
  ]
  const samples:Point[]=Array.from({length:116},(_,i)=>{
    const j=Math.min(22,Math.floor(i/5)),u=i/5-j,a=points[j],b=points[j+1]
    return [a[0]+u*(b[0]-a[0]),0,a[2]+u*(b[2]-a[2])]
  })
  const bend=new Route(key,{length:115,first:35,last:102,stops:[],speed:samples.map(()=>20),points:samples})
  const p:Point[]=[[522,0,1116],[520,0,1123],[515.51,0,1137.75],[514.48,0,1141.29],
    [514.39,0,1142.01],[514.38,0,1142.77],[514.24,0,1143.36],[513.8,0,1143.6],
    [511.51,0,1143.59],[507.9,0,1144.31],[501.85,0,1146.73],[430,0,1176]]
  const road:Edge={p,v:6,w:14474163,next:[[0,[p.at(-1)!,[545,0,1190],p[0]]]]}
  // The driver starts on the neighbouring alignment, so the first
  // rail crossing alone cannot detect the turn into the departing tram.
  const adjacent=straight(i=>[520-(i-200)*.3,0,1123+(i-200)*.95])
  const sim=createTraffic({version:1,modes:{car:[road]}},ground,{[key]:bend,adjacent},[{id:115,kind:'car',edge:0,s:0,speed:5}])
  const t={key,s:berth?47.27:17,speed:0,doors:berth?1:0}
  const focus=bend.pose(t.s)
  for(let i=0;i<460;i++){
    const row=sim.update({dt:.1,focus,trams:[t]})[0]
    assert.ok(row)
    assert.ok(!overlaps({...row,tx:-Math.sin(row.yaw),tz:-Math.cos(row.yaw),h:2.4,w:.97},{...bend.pose(t.s),h:17,w:1.35}))
    if(i===80){assert.ok(sim.room(t)>0);t.doors=0}
    if(i===150)assert.ok(sim.room(t)>0)
    if(i>150){
      t.speed=Math.min(5,t.speed+.12,sim.room(t)*10)
      t.s+=t.speed*.1
    }
    if(i===459)assert.ok(t.s>108&&row.x<500)
  }
})

test('a stopped exit leaves the side street open in every queue order',()=>{
  const edge=(a:Point,b:Point):Edge=>({w:1,v:5,p:[a,b],next:[[0,[b,[140,0,140],a]]]})
  const modes={car:[edge([-36,0,0],[150,0,0])],cycle:[edge([0,0,-13],[0,0,150])]}
  const starts:Start[]=[
    {kind:'car',id:1,edge:0,s:40.2,speed:0},
    {kind:'car',id:2,edge:0,s:25,speed:5},
    {kind:'cycle',id:3,edge:0,s:0,speed:2}
  ]
  const obstruction={x:9,y:0,z:0,tx:0,tz:1,speed:0}
  const focus={x:0,z:0}
  for(const order of permutations(starts)){
    const sim=createTraffic({version:1,modes},ground,{},order)
    let crossed=false
    for(let i=0;i<180;i++){
      const rows=sim.update({dt:.1,focus,trams:i<100?[obstruction]:[]})
      const car=rows.find(p=>p.id===2),rider=rows.find(p=>p.id===3)
      assert.ok(car&&rider&&rows.length===3)
      if(i<100){
        assert.ok(car.x< -2.78,'queue occupies cycle crossing')
        if(rider.z>5)crossed=true
      }
      if(i===179)assert.ok(car.x>12)
    }
    assert.ok(crossed)
  }
})

test('the sweep bound includes the clearance margin at a rotated tail corner',()=>{
  const arc={pose(s:number){
    const a=s/18
    return {x:18*Math.sin(a),z:18*(1-Math.cos(a)),tx:Math.cos(a),tz:Math.sin(a),y:0}
  }}
  // The cycle misses each axis by 12.9 cm. The group uses a different
  // tangent and the projected gap on that axis exceeds 13 cm.
  const p={x:-18.379,z:1.859,y:0,tx:1,tz:0,h:1,w:.38}
  const tram={key,s:0,speed:0}
  const clearance=createClearance({[key]:arc},[34],()=>[],overlaps,()=>p)
  clearance.refresh([{p,prev:p}])
  const test=clearance.protect(tram)({...p,x:-40})
  assert.ok(test&&overlaps(p,{...arc.pose(0),h:17.25,w:1.35},.13))
  assert.ok(test(p,.13))
  assert.equal(clearance.room(tram),0)
})

// A short bend swings the tail towards a lane 2.9 m from the track.
function opposingLane(x:number){
  const bend=straight(i=>[i,0,Math.max(0,i-205)*.04])
  const p:Point[]=[[x,0,-2.9],[-80,0,-2.9]]
  const road:Edge={w:1,v:5,p,next:[[0,[p[1],[125,0,-150],p[0]]]]}
  const sim=createTraffic({version:1,modes:{car:[road]}},ground,{[key]:bend,shared:bend},
    [{id:1,kind:'car',edge:0,s:0,speed:0}])
  return {sim,bend}
}

for(const doors of [0,1])test('an opposing car clears a tram stopped behind it with doors '+(doors?'open':'closed'),()=>{
  // After Karhupuisto the tram arrives moving. At Viiskulma the car
  // already occupies the departure sweep when the doors open.
  const {sim,bend}=opposingLane(doors?186.831:194)
  const t=doors?{key,s:195.5,speed:0,doors}:{key,s:30,speed:5,doors}
  for(let i=0;i<480;i++){
    const row=sim.update({dt:.1,focus:{x:150,z:0},trams:[t]})[0]
    assert.ok(row)
    assert.ok(!overlaps({...row,tx:-Math.sin(row.yaw),tz:-Math.cos(row.yaw),h:2.4,w:.97},{...bend.pose(t.s),h:17,w:1.35}))
    if(t.doors&&i<60)continue
    t.doors=0
    t.speed=Math.min(5,t.speed+.12,sim.room(t)*10)
    t.s+=t.speed*.1
    if(i===479)assert.ok(t.s>230&&row.x<165)
  }
})

test('a trailing service cannot reserve a turn through the nearer tram at Viiskulma',()=>{
  for(const name of [key,'shared'])for(const reverse of [true,false]){
    const {sim,bend}=opposingLane(194)
    const front={key:name,s:170,speed:0},rear={key,s:30,speed:5}
    const trams=reverse?[rear,front]:[front,rear]
    let passed=false
    for(let i=0;i<100;i++){
      const row=sim.update({dt:.1,focus,trams})[0]
      assert.ok(row)
      for(const t of trams)assert.ok(!overlaps({...row,tx:-Math.sin(row.yaw),tz:-Math.cos(row.yaw),h:2.4,w:.97},
        {...bend.pose(t.s),h:17,w:1.35}))
      if(row.x<164)passed=true
      rear.s+=.5
    }
    assert.ok(passed)
  }
})

for(const tight of [true,false])test('a close follower leaves the '+(tight?'tight':'ordinary')+' Eira turn clear',()=>{
  // At Eira the turning car and its follower are clear of each other,
  // but their 45 cm approach margins still touch at the rear bumper.
  const lead=tight?[-264.615,0,1317.079]:[-264.54,0,1317.16]
  const rear:Point=tight?[.34645,0,-.26366]:[.49,0,-.27]
  junction([
    {kind:'car',speed:0,path:[lead,[-264.8,0,1316.89],[-265.38,0,1316.6],[-266.07,0,1316.43],
      [-266.85,0,1316.37],[-267.67,0,1316.39],[-270.13,0,1316.6],[-355,0,1324]].map(([x,y,z])=>[x+260,y,z-1316]),cleared:p=>p.x< -24},
    {kind:'car',speed:0,path:[rear,[-3.41,0,.06],[-10.13,0,.6],[-95,0,8]],cleared:p=>p.x< -24}
  ],12)
})

for(const hz of [15,60])for(const kind of ['parallel','crossing'])
  test('a parked tram reserves its body only for a '+kind+' road at '+hz+' Hz',()=>{
    const parallel=kind==='parallel'
    for(const clear of [false,true]){
      const z=clear?2.46:2.41,x=clear?123:118
      const p:Point[]=parallel?[[230,0,2.72],[226,0,z],[115,0,z]]:[[x,0,-36],[x,0,44]]
      const road:Edge={p,v:5,w:1,next:[[0,[p[p.length-1],[100,0,70],[230,0,70],p[0]]]]}
      const sim=createTraffic({version:1,modes:{car:[road]}},ground,routes,
        [{id:1318,kind:'car',edge:0,s:0,speed:2.66}])
      const parked={key,s:parallel?200:100,uid:'own',parked:true,doors:1,speed:0}
      let passed=false
      for(let i=0;i<16*hz;i++){
        const [row]=sim.update({dt:1/hz,focus,limit:Infinity,trams:[parked]})
        assert.ok(row)
        const box={...row,tx:-Math.sin(row.yaw),tz:-Math.cos(row.yaw),h:2.4,w:.97}
        assert.ok(!overlaps(box,{...route.pose(parked.s),h:17,w:1.35},.13),'physical clearance')
        if(parallel?row.x<180:row.z>5){passed=true;break}
      }
      assert.equal(passed,clear)
    }
  })

test('the parallel lane at Metsolantie drains while the inbound tram serves its stop',()=>{
  // The lane narrows to 21 cm of lateral clearance. It never turns into
  // the approaching track, even though it brushes the 25 cm turn margin.
  const p:Point[]=[[230,0,2.72],[226,0,2.53],[115,0,2.53]]
  const road:Edge={p,v:5,w:73225130,next:[[0,[p[2],[100,0,70],[230,0,70],p[0]]]]}
  const sim=createTraffic({version:1,modes:{car:[road]}},ground,routes,[{id:1318,kind:'car',edge:0,s:0,speed:2.66}])
  const t={key,s:200,speed:0,doors:1}
  for(let i=0;i<110;i++){
    const [row]=sim.update({dt:.1,focus,trams:[t]})
    assert.ok(row)
    assert.ok(!overlaps({...row,tx:-Math.sin(row.yaw),tz:-Math.cos(row.yaw),h:2.4,w:.97},
      {...route.pose(t.s),h:17,w:1.35},.13))
    assert.ok(sim.room(t)>25)
    if(i===109)assert.ok(row.x<180)
  }
})

for(const hz of [15,60])test('a stopped cab keeps priority over new approaches in both gears at '+hz+' Hz',()=>{
  for(const direction of [1,-1] as const)for(const distance of [30,35]){
    const x=direction===1?100:300
    const lane=(d:number,slope:number,edge:number):Edge=>{
      const at=(z:number):Point=>[x+direction*(d-z*slope),0,z]
      const p=[at(-80),at(80)]
      return {p,v:5,w:edge+1,next:[[edge,[p[1],[200,0,165],[200,0,-100],p[0]]]]}
    }
    const car=[lane(20,0,0),lane(distance,.6,1)]
    const starts:Start[]=[{id:1,kind:'car',edge:0,s:80,speed:0}]
    for(const d of [6,13])starts.push({id:starts.length+1,kind:'car',edge:1,s:80*Math.hypot(1,.6)-d,speed:3})
    for(const order of permutations(starts)){
      const sim=createTraffic({version:1,modes:{car}},ground,routes,order)
      const road:RoadRoom=sim.room
      const cab=new Cab(route,x,{direction})
      const train=()=>({uid:'own',key,s:cab.s,speed:cab.speed})
      sim.advance(0,[train()],{x,z:0})
      assert.equal(sim.room(train(),direction),0)
      // Reverse is limited to 3.34 m/s. Allow 22 s for the same
      // 55 m and a further ten for both following cars to leave.
      const through=direction===1?14:22
      let passed=false,cleared=false
      for(let i=0;i<(through+10)*hz;i++){
        drive(cab,1/hz,{power:1},[],undefined,road)
        const rows=sim.update({dt:1/hz,focus:{x,z:0},trams:[train()]})
        assert.equal(rows.length,3)
        const body={...route.pose(cab.s),h:17,w:1.35}
        passed||=(cab.s-x)*direction>distance+20
        for(const row of rows){
          const box={...row,tx:-Math.sin(row.yaw),tz:-Math.cos(row.yaw),h:2.4,w:.97}
          assert.ok(!overlaps(body,box,.13))
          if(row.id!==1&&!passed)assert.ok(row.z<0,'new arrival displaced the waiting tram')
        }
        if(i===through*hz)assert.ok(passed,'the occupant must leave and the tram must pass')
        if(rows.every(q=>q.z>4)){cleared=true;break}
      }
      assert.ok(cleared,'the queue must resume once the tram has gone')
    }
  }
})

test('tram priority leaves the exit of a three-car queue clear in all six orders',()=>{
  // The driver crossing at x=120 needs the eastbound lane. Its head
  // needs to cross back through the same tram's approaching sweep.
  for(const z of [6,5.5]){
    const paths:Point[][]=[[[120,0,1.8],[120,0,120]],[[120,0,z],[260,0,z]],[[125,0,z],[125,0,-120]]]
    const car=paths.map((p,i):Edge=>({w:i+1,v:5,p,next:[[i,[p[1],[260,0,180],[240,0,-130],p[0]]]]}))
    const starts:Start[]=paths.map((_,edge)=>({kind:'car',edge,id:edge+1,s:0,speed:0}))
    for(const order of permutations(starts)){
      const sim=createTraffic({version:1,modes:{car}},ground,routes,order)
      const road:RoadRoom=sim.room
      const cab=new Cab(route,100)
      const train=()=>({uid:'own',key,s:cab.s,speed:cab.speed})
      sim.advance(0,[train()],focus)
      for(let i=0;i<18*30;i++){
        drive(cab,1/30,{power:1},[],undefined,road)
        const rows=sim.update({dt:1/30,focus,trams:[train()]})
        assert.equal(rows.length,3)
        const boxes=rows.map(row=>({...row,tx:-Math.sin(row.yaw),tz:-Math.cos(row.yaw),h:2.4,w:.97}))
        for(const [j,box] of boxes.entries()){
          assert.ok(!overlaps(box,{...route.pose(cab.s),h:17,w:1.35},.13))
          for(const other of boxes.slice(0,j))assert.ok(!overlaps(box,other,.2))
        }
      }
      assert.ok(cab.s>150,JSON.stringify(sim.inspect(focus,180)))
    }
  }
})

test('a turn into an opposing lane waits before crossing the adjacent track',()=>{
  const adjacent=straight(i=>[i,0,-8])
  const p:Point[]=[[150,0,-18],[150,0,-4],[149,0,-2],[147,0,0],[40,0,0]]
  const road:Edge={p,v:5,w:1,next:[[0,[p[4],[40,0,-30],p[0]]]]}
  const sim=createTraffic({version:1,modes:{car:[road]}},ground,{[key]:route,adjacent},
    [{id:1,kind:'car',edge:0,s:0,speed:0}])
  const t={key,s:100,speed:0,doors:1}
  for(let i=0;i<100;i++){
    sim.advance(.1,[t])
    assert.equal(sim.room({key:'adjacent',s:120,speed:0}),Infinity)
  }
  assert.equal(sim.inspect(focus,100)[0].blockedBy,key)
  t.doors=0
  t.speed=6
  for(let i=0;i<200;i++){
    sim.advance(.1,[t])
    t.s+=Math.min(.6,sim.room(t))
  }
  assert.ok(t.s>210)
  assert.ok(sim.inspect(focus,150)[0].x<140)
})

function transformed(approaches:Approach[],angle:number,dx:number,dz:number){
  const c=Math.cos(angle),s=Math.sin(angle)
  return approaches.map(({path,cleared,...rest})=>({
    ...rest,
    path:path.map(([x,y,z]):Point=>[dx+x*c-z*s,y,dz+x*s+z*c]),
    cleared:({x,z}:{x:number,z:number})=>cleared({x:(x-dx)*c+(z-dz)*s,z:(z-dz)*c-(x-dx)*s})
  }))
}

for(const [angle,offset] of [[0,0],[.73,.14],[-1.95,-.12]]){
  const dx=offset*100,dz=offset*50
  const line=(x:number,bearing:number)=>straight(i=>[
    dx+x*Math.cos(angle)-(i-200)*Math.sin(angle+bearing),0,
    dz+x*Math.sin(angle)+(i-200)*Math.cos(angle+bearing)])

  test('a queue drains around a bend back across its approach, rotation '+angle,()=>{
    const loop:Point[]=[[-15.82,0,-8.26],[-17.62,0,-8.98],[-19.19,0,-7.84],[-20.04,0,-6.04],
      [-20.20,0,-4.06],[-20.04,0,-2.06],[-19.8,0,-.08],[-18.69,0,1.55],[-16.87,0,1.95],
      [-15.5,0,.83],[-12.53,0,-1.85],[60,0,-68]]
    const cleared=(p:{x:number})=>p.x>3
    junction(transformed([
      {kind:'car',speed:4.7,path:loop,cleared},
      {kind:'car',speed:4,path:[[-6.17+offset,0,-2.2],...loop],cleared}
    ],angle,offset*100,offset*50),18)
  })

  test('two cars and a turning cyclist share a narrow junction, rotation '+angle,()=>{
    junction(transformed([
      {kind:'car',speed:4.2,cleared:p=>p.x>16,path:[[7.92+offset,0,-12.41],[2.21,0,-4.9],[1.22,0,-3.53],
        [.45,0,-2.29],[-.04,0,-1.28],[-.28,0,-.53],[-.38,0,.18],[-.31,0,.85],[-.04,0,1.45],[.46,0,1.98],[100,0,78]]},
      {kind:'car',speed:5,cleared:p=>p.x< -16,path:[[12.08,0,7.07],[2.32,0,-.44],[.83,0,-1.59],
        [-4.13,0,-5.47],[-105,0,-80]]},
      {kind:'cycle',speed:3,cleared:p=>p.z< -16,path:[[-6.95,0,-2.68],[-1.59,0,1.51],[-.97,0,1.85],
        [-.31,0,1.99],[.38,0,1.95],[1.07,0,1.76],[1.75,0,1.44],[2.39,0,1.02],[2.97,0,.51],[3.46,0,-.05],
        [9.41,0,-7.88],[70,0,-86]]}
    ],angle,offset*100,offset*50),18)
  })

  test('a bus and car can both clear the next track after opposing turns, rotation '+angle,()=>{
    junction(transformed([
      {kind:'bus',speed:4,s:14,cleared:p=>p.z< -24,path:[[-2,0,-20],[-2,0,-5],[-2.9,0,-1.3],
        [-3.5,0,.6],[-3.1,0,2.5],[-1.8,0,4],[6.8,0,12.3],[8.7,0,12.6],[10.3,0,11.5],
        [11.1,0,9.6],[12.8,0,3.9],[13.4,0,-.1],[13,0,-100]]},
      {kind:'car',speed:4,s:17+offset,cleared:p=>p.x< -10,path:[[28.6,0,28.9],[1.1,0,2.7],
        [-.6,0,1.8],[-2.5,0,2.5],[-4,0,3.8],[-60,0,80]]}
    ],angle,dx,dz),22,{near:line(3,.24),far:line(16,.24)})
  })

  test('opposing U-turns keep braking space on both sides of the rails, rotation '+angle,()=>{
    // A few centimetres can put the next sample just before a tight
    // corner. Check the same approach on both sides of that boundary.
    for(const s of [32.5,33+offset,33.15,33.5])junction(transformed([
      {kind:'car',s:4,speed:4,cleared:p=>p.z< -20,path:[[-.85,0,-13.08],[-1.28,0,-11.8],
        [-2.8,0,-6.48],[-3.07,0,-5.71],[-3.95,0,-3.53],[-4.22,0,-2.52],[-4.22,0,-1.87],
        [-3.97,0,-1.37],[-3.42,0,-1.04],[-.37,0,-.07],[2.45,0,.8],[3.16,0,1.02],
        [3.83,0,1.07],[4.39,0,.83],[4.85,0,.34],[5.22,0,-.33],[5.53,0,-1.12],[5.95,0,-2.54],
        [6.23,0,-3.62],[7.72,0,-8.9],[19.5,0,-47.71],[40,0,-120]]},
      {kind:'car',s,speed:4,cleared:p=>p.z>20,path:[[-4.81,0,38.38],[2.27,0,8.26],
        [4,0,3.42],[4.55,0,1.89],[4.8,0,1.07],[4.98,0,.28],[5.04,0,-.45],[4.93,0,-1.08],
        [4.62,0,-1.58],[4.05,0,-1.9],[3.35,0,-2.11],[.55,0,-2.98],[-2.49,0,-3.94],
        [-3.11,0,-3.99],[-3.58,0,-3.72],[-3.93,0,-3.2],[-4.25,0,-2.23],[-4.86,0,.81],
        [-5.3,0,2.39],[-6.44,0,6.6],[-7.49,0,10.83],[-10.59,0,23.53],[-26,0,120]]}
    ],angle,dx,dz),18,{near:line(-2.2,.267),far:line(1,.267)})
  })

  test('opposing turns leave a single lane in sequence, rotation '+angle,()=>{
    const fromNorth:Point[]=[[10.49,0,-20.28],[8.75,0,-21.17],[6.83,0,-20.86],[5.74,0,-19.22],
      [2.23,0,-12.03],[.13,0,-8.63],[.13,0,-6.7],[1.35,0,-5.13],[3.03,0,-4.05],[95,0,46]]
    const fromSouth:Point[]=[[-10.51+offset,0,5.78],[-7.08,0,3.73],[-3.85,0,1.36],[-1.25,0,-1.66],
      [.13,0,-6.7],[.13,0,-8.63],[2.23,0,-12.03],[5.74,0,-19.22],[10,0,-21],[10,0,-105]]
    const turns=transformed([
      {kind:'car',speed:0,path:fromNorth,cleared:p=>p.x>18},
      {kind:'car',speed:5,path:fromSouth,cleared:p=>p.z< -30}
    ],angle,offset*100,offset*50)
    junction(turns,20)
    const car=turns.map(({path:p},i):Edge=>({w:i+1,v:5,p,next:[[i,[p.at(-1)!,[170,0,170],p[0]]]]}))
    const starts:Start[]=turns.map(({speed},edge)=>({kind:'car',edge,id:edge+1,s:0,speed}))
    const tx=-Math.sin(angle),tz=Math.cos(angle)
    const train={x:offset*100+5*tz-36*tx,y:0,z:offset*50-5*tx-36*tz,tx,tz,speed:0}
    for(const order of permutations(starts)){
      const sim=createTraffic({version:1,modes:{car}},ground,{},order)
      const focus={x:0,z:0}
      for(let i=0;i<260;i++){
        const rows=sim.update({dt:.1,focus,trams:i<60?[train]:[]})
        assert.equal(rows.length,2)
        const boxes=rows.map(p=>({...p,h:2.4,w:.97,tx:-Math.sin(p.yaw),tz:-Math.cos(p.yaw)}))
        assert.ok(!overlaps(boxes[0],boxes[1],.2))
        if(i<60){
          const south=rows.find(p=>p.id===2)!
          assert.ok((south.x-train.x)*tx+(south.z-train.z)*tz>32,'entered while the opposing exit was blocked')
          for(const box of boxes)assert.ok(!overlaps(box,{...train,h:18,w:1.75}))
        }
        if(i===259)for(const p of rows)assert.ok(turns[p.id-1].cleared(p),JSON.stringify(sim.inspect(focus,150)))
      }
      const work=sim.profile()
      assert.equal(work.requests,520)
      assert.ok(work.pairs<=work.ticks&&work.conflicts>0&&work.cells<=37**2*work.conflicts)
      assert.ok(work.peakCells<=37**2)
      sim.begin()
      assert.equal(sim.profile().ticks,0)
    }
  })
}

test('a circular queue leaves space to clear the next track after the tram passes',()=>{
  const edge=(w:number,p:Point[],next:Edge['next']):Edge=>({w,p,next,v:5})
  const entry:Point=[2,0,-8],merge:Point=[-1,0,-8],split:Point=[8,0,3]
  const car=[
    edge(1,[[70,0,-33],[10,0,-9],entry],[[1,[entry,merge]]]),
    edge(2,[merge,[-5,0,-6],[-8,0,-2],[-8,0,2],[-6,0,6],[-2,0,9],[2,0,9],[6,0,7],split],
      [[2,[split,[8,0,1]]],[3,[split,[10,0,0]]]]),
    edge(3,[[8,0,1],[8,0,-2],[6,0,-5],[2,0,-7]],[[1,[[2,0,-7],merge]]]),
    edge(4,[[10,0,0],[150,0,-37]],[[0,[[150,0,-37],[170,0,-100],[70,0,-33]]]])
  ]
  const cross=straight(i=>[i-200,0,0])
  const focus={x:0,z:0}
  const starts:Start[]=Array.from({length:6},(_,i)=>({id:i+1,s:62-i*9,edge:0,kind:'car',speed:4}))
  for(const order of [starts,starts.slice().reverse()]){
    const sim=createTraffic({version:1,modes:{car}},ground,{cross},order)
    const passed=new Set<number>()
    for(let i=0;i<1200;i++){
      const rows=sim.update({dt:.1,focus,trams:i<100?[{key:'cross',s:200,speed:0,doors:1}]:[]})
      const boxes=rows.map(p=>({...p,h:2.4,w:.97,tx:-Math.sin(p.yaw),tz:-Math.cos(p.yaw)}))
      for(const [j,p] of boxes.entries()){
        for(const q of boxes.slice(0,j))assert.ok(!overlaps(p,q,.2),'road contact')
        if(i<100)assert.ok(!overlaps(p,{...cross.pose(200),h:17,w:1.35},.13),'tram contact')
        if(p.x>18&&p.tx>0)passed.add(p.id)
      }
      if(passed.size===starts.length)break
      assert.equal(rows.length,starts.length)
    }
    assert.equal(passed.size,starts.length,JSON.stringify(sim.inspect(focus,200)))
  }
})

test('a queue on the far side leaves room for the rear to swing through a shared turn',()=>{
  const turn:Point[]=[[15,0,-4.8],[11.79,0,-3.34],[10.81,0,-2.92],[10.13,0,-2.66],[8.66,0,-2.23],
    [6.02,0,-1.61],[5.19,0,-1.46],[3.42,0,-1.25],[2.56,0,-1.12],[1.75,0,-.94],[1.06,0,-.68],
    [.5,0,-.3],[.13,0,.22],[-.02,0,.93],[-.08,0,2.57],[-.14,0,3.43],[-.3,0,7.72],[-.43,0,14],[-.4,0,120]]
  const merge:Point[]=[[-1,0,-22],[-.99,0,-14.19],[-.98,0,-11.58],[-.98,0,-10.47],[-1.03,0,-8.76],
    [-1.19,0,-5.94],[-1.28,0,-4.21],[-1.26,0,-3.51],[-1.12,0,-2.86],[-.92,0,-2.24],[-.42,0,-1.04],
    [-.21,0,-.42],[-.06,0,.23],[-.02,0,.93],[-.08,0,2.57],[-.14,0,3.43],[0,0,4.04],[.46,0,4.36],
    [1.17,0,4.45],[2.05,0,4.38],[3.95,0,4.11],[4.82,0,4.05],[120,0,4.1]]
  const kinds:Start['kind'][]=['bus','car','cycle']
  for(const first of kinds)for(const second of kinds){
    const starts=first==='bus'&&second==='car'?[5.7,6,6.3,6.5,6.7,7.2,7.7,8]:[6]
    for(const s of starts)junction([
      {kind:first,s:5.5,speed:s>6.5?1.5:0,path:turn,cleared:p=>p.z>13},
      {kind:second,s,speed:5,path:merge,cleared:p=>p.x>10},
      {kind:'car',speed:0,path:[[-.3,0,3],[-.4,0,140]],cleared:p=>p.z>20}
    ],14,{cross:railSpur(8)})
  }
})

test('two entrances cannot keep taking the same circulation space from each other',()=>{
  const car:Edge[]=[]
  for(const side of [1,-1]){
    const p=(x:number,z:number):Point=>[x*side,0,z*side]
    const j=car.length
    car.push(
      {w:j,v:5,p:[p(-90,-6),p(-8,-6)],next:[[j+1,[p(-8,-6),p(-5,-6)]]]},
      {w:j+1,v:5,p:[p(-5,-6),p(5,-6)],next:[[j+2,[p(5,-6),p(8,-6)]],[(j+4)%6,[p(5,-6),p(5,6)]]]},
      {w:j+2,v:5,p:[p(8,-6),p(150,-6)],next:[[j,[p(150,-6),p(150,-110),p(-90,-6)]]]}
    )
  }
  for(const speed of [0,2,5])for(const offset of [-.3,0,.3]){
    const starts:Start[]=[{id:1,kind:'car',edge:0,s:70,speed},{id:2,kind:'car',edge:3,s:70+offset,speed}]
    const sim=createTraffic({version:1,modes:{car}},ground,{},starts)
    const passed=new Set<number>()
    for(let i=0;i<200;i++){
      sim.advance(.1,[])
      const cars=sim.inspect({x:0,z:0},150)
      assert.equal(cars.length,2)
      assert.ok(cars.filter(p=>Math.abs(p.x)<5).length<=1,'overbooked the loop')
      for(const p of cars)if(p.x*p.tx>15)passed.add(p.id)
      if(passed.size===2)break
    }
    assert.equal(passed.size,2,JSON.stringify({speed,offset}))
  }
})

test('a bus leaves the crossing free for the rider holding up the opposing bus',()=>{
  for(const s of [0,.5,1])junction([
    {kind:'bus',speed:0,cleared:p=>p.x>21,path:[[-5.35,0,-5.89],[-4.5,0,-5.31],[.52,0,-1.97],
      [5.3,0,1.22],[10.17,0,4.46],[19.48,0,10.67],[100,0,64]]},
    {kind:'bus',s,speed:5,cleared:p=>p.x< -21,path:[[20.5,0,7.69],[11.86,0,1.92],[6.99,0,-1.32],
      [2.21,0,-4.51],[-2.81,0,-7.85],[-3.43,0,-8.31],[-3.97,0,-8.81],[-4.45,0,-9.35],
      [-5.27,0,-10.49],[-6.83,0,-13.24],[-7.4,0,-14.13],[-7.82,0,-14.71],[-8.29,0,-15.25],
      [-8.83,0,-15.77],[-9.43,0,-16.25],[-100,0,-81]]},
    {kind:'cycle',speed:0,cleared:p=>p.z< -15,path:[[2.73,0,-.06],[2.95,0,-.03],[3.7,0,-.06],
      [4.43,0,-.2],[5.13,0,-.46],[5.78,0,-.83],[6.35,0,-1.3],[6.82,0,-1.88],[70,0,-95]]}
  ],18)
})

test('the tram can clear an occupied turn before the next bend reaches the opposing lane',()=>{
  const bend=straight(i=>[i,0,Math.max(0,i-142)*.12])
  const p={x:132,y:0,z:-3,tx:-1,tz:0,h:2.4,w:.97}
  const tram={key,s:100,speed:0}
  const room=(x:number)=>{
    const sim=createClearance({[key]:bend},[34],()=>[],overlaps,({p},d)=>
      p.x-d>x?{...p,x:p.x-d}:{...p,x,z:p.z+d-(p.x-x),tx:0,tz:1})
    sim.refresh([{p,prev:p}])
    return sim.room(tram)
  }
  // The straight tram body reaches the opposing car at the bend at
  // 142 m. The existing 10 m stop must still protect the car.
  for(const x of [106,108,110])assert.equal(room(x),32)
  assert.equal(room(114),0,'the rear would still obstruct the turn at the stop')
  assert.equal(room(124),0,'the tram has not yet entered the crossing')
})

test('a stopped turn leaves the exit clear for a crossing held by a passing tram',()=>{
  const paths:Point[][]=[
    [[-12,0,-5],[-11,0,-3.3],[6,0,4.8],[100,0,44]],
    [[-8,0,14.4],[1.5,0,9.4],[4.6,0,6.4],[7,0,2],[9.6,0,-8],[10,0,-110]],
    [[8.5,0,2.5],[-9,0,-5.7],[-11,0,-6],[-13,0,-5],[-16,0,-2],[-21,0,1.3],[-110,0,30]]
  ]
  const car=paths.map((p,i):Edge=>({p,w:i,v:5,next:[[i,[p.at(-1)!,[170,0,170],p[0]]]]}))
  const track=(x:number)=>new Route('track'+x,{length:140,first:0,last:140,
    points:[[x+42,0,-56],[x,0,0],[x-42,0,56]],speed:[45,45,45],stops:[]})
  const tram={x:-4,y:0,z:-15,tx:0,tz:1,speed:0}
  // On the wider crossing the exit lies beyond the temporary stop.
  for(const [a,b] of [[-6.5,-2],[-7.5,0]])for(const s of [0,1,2]){
    const tracks={a:track(a),b:track(b)}
    const cars:Start[]=car.map((_,edge)=>({id:edge+1,kind:'car',edge,s:edge===1?s:0,speed:edge===1?5:0}))
    const sim=createTraffic({version:1,modes:{car}},ground,tracks,cars)
    for(let i=0;i<200;i++){
      const rows=sim.update({dt:.1,focus:{x:0,z:0},trams:i<40?[tram]:[]})
      const boxes=rows.map(p=>({...p,h:2.4,w:.97,tx:-Math.sin(p.yaw),tz:-Math.cos(p.yaw)}))
      assert.equal(boxes.length,3)
      for(const [j,p] of boxes.entries()){
        for(const q of boxes.slice(0,j))assert.ok(!overlaps(p,q,.2))
        if(i<40)assert.ok(!overlaps(p,{...tram,h:18,w:1.75}))
      }
    }
    const [east,north,west]=sim.inspect({x:0,z:0},150).sort((a,b)=>a.id-b.id)
    assert.ok(east.x>20&&north.z< -15&&west.x< -20,JSON.stringify([east,north,west]))
  }
})

test('a slow tram keeps an oncoming driver out of its full departure sweep',()=>{
  const clearance=createClearance(routes,[34],()=>[],overlaps,()=>{throw Error('Unexpected road sampling')})
  for(const dir of [1,-1])for(const h of [1,2.4,6]){
    const protect=clearance.protect({key,s:200,speed:dir})
    const incoming={x:200+dir*55,y:0,z:5,tx:-dir,tz:0,h,w:1.28}
    const lane={...incoming,z:0}
    assert.ok(protect(incoming)?.(lane,.15))
    assert.ok(!protect(lane)?.(lane,.15),'a driver already inside needs to leave')
    assert.ok(!protect({...incoming,tx:dir})?.(lane,.15),'a driver moving away can proceed')
  }
})

test('a rejoining driver waits for a blocked turn before occupying a through track',()=>{
  const dwell=straight(i=>[2.9,0,i-200]),through=straight(i=>[i-200,0,0])
  const p:Point[]=[[-1,0,0],[2.9,0,0],[2.9,0,-110]]
  const car:Edge[]=[
    {w:1,p,v:5,next:[[0,[p[2],[-120,0,-110],p[0]]]]},
    {w:2,p:[[-500,0,1200],[5500,0,1200]],v:5,next:[[1,[[5500,0,1200],[0,0,1800],[-500,0,1200]]]]}
  ]
  // Use a full pool so the distant road runs on the staggered clock.
  const starts:Start[]=Array.from({length:320},(_,i)=>({id:i+1,kind:'car',edge:i?1:0,s:i*12,speed:2}))
  const sim=createTraffic({version:1,modes:{car}},ground,{dwell,through},starts)
  const approaching={key:'through',s:120,speed:7}
  const trams=[{key:'dwell',s:145,speed:0,doors:1},approaching]
  sim.advance(0,trams,{x:-500,z:0})
  const focus={x:-332,z:0}
  sim.advance(.1,trams,focus)
  assert.equal(sim.room(approaching),Infinity,'do not place the queue across another service')
  sim.advance(.1,[],focus)
  const [driver]=sim.inspect({x:0,z:0},120)
  assert.equal(driver.id,1)
  assert.ok(driver.x> -1&&driver.x<0,'resume at the original road position')
})

for(const hz of [15,60])for(const jump of [false,true]){
  test((jump?'returning':'new')+' drivers need room for their rear beyond the first track at '+hz+' Hz',()=>{
    const through=straight(i=>[0,0,i-200])
    const table=new Timetable({through},{week,routes:{through:[
      {date:week,trip_id:'shared',arrivals:[100,139],departures:[100,139]}
    ]}})
    // The normal seed places a car on the through track. A distant road
    // keeps the production-sized pool without adding traffic to the crossing.
    const p:Point[]=[[-181,0,0],[150,0,0]]
    const far:Point[]=[[-500,0,1200],[550000,0,1200]]
    const car:Edge[]=[
      {w:1,p,v:5,next:[[0,[p[1],[-120,0,-110],p[0]]]]},
      {w:2,p:far,v:5,next:[[1,[far[1],[0,0,1800],far[0]]]]}
    ]
    for(const offset of [9.3,9.6,32])for(const small of jump?[false]:[false,true]){
      const dwell=straight(i=>[offset,0,i-200])
      const sim=createTraffic({version:1,modes:{car:small?car.slice(0,1):car}},ground,{dwell,through})
      const sep=new Separation(table,95),room:RoadRoom=sim.room
      let stalls=0,train=sep.at(95)[0]
      room.onStall=()=>stalls++
      const parked={key:'dwell',s:200,speed:0,parked:true,doors:1}
      const focus={x:0,z:-160}
      if(jump)sim.advance(0,[parked,train],{x:0,z:-500})
      sim.advance(0,[parked,train],focus)
      if(offset===32)assert.equal(sim.inspect({x:0,z:0},2).length,1,'an open exit permits entry')
      for(let i=1;i<=85*hz&&train.s<250;i++){
        train=sep.at(95+i/hz,null,null,room)[0]
        sim.advance(1/hz,[parked,train],{x:0,z:train.s-200})
      }
      assert.equal(stalls,0,'no gridlock at '+offset+' m')
      assert.ok(train.s>=250,'the through train crosses even while the second line stays occupied')
      for(let i=0;i<8*hz;i++)sim.advance(1/hz,[train],focus)
      const carAfter=sim.inspect({x:0,z:0},130).find(a=>a.way===1)
      assert.ok(carAfter&&carAfter.x>offset,'the same road crossing opens after the parked tram leaves')
    }
  })
}

test('two nearby rail crossings cannot queue over each other’s exits',()=>{
  const tracks={a:straight(i=>[0,0,i-200]),b:straight(i=>[i-200,0,-8])}
  const a={key:'a',s:200,speed:0,parked:true},b={key:'b',s:208,speed:0,parked:true}
  for(const x of [6,7,8]){
    const paths:Point[][]=[[[-6,0,0],[150,0,0]],[[x,0,13],[x,0,-150]]]
    const car=paths.map((p,i):Edge=>({w:i,p,v:5,next:[[i,[p[1],[160,0,150],p[0]]]]}))
    const starts:Start[]=car.map((_,edge)=>({id:edge+1,kind:'car',edge,s:0,speed:edge?3:0}))
    const sim=createTraffic({version:1,modes:{car}},ground,tracks,starts)
    for(let i=0;i<200;i++){
      sim.advance(.1,i<60?[a,b]:i<130?[b]:[])
      const [east,north]=sim.inspect({x:0,z:0},120)
      if(i<60)assert.ok(east.x< -4)
      if(i===129)assert.ok(east.x>18&&north.z> -4,'the first crossing must drain while the next is closed')
      if(i===199)assert.ok(north.z< -15)
    }
  }
})

test('coincident clearance samples keep separate bodies, routes, directions and braking ranges',()=>{
  const tracks={...routes,bridge:straight(i=>[i,8,0])}
  const create=()=>createClearance(tracks,[34],()=>[],overlaps,()=>{throw Error('Unexpected turn')})
  const sim=create(),p={x:148,y:0,z:0,tx:1,tz:0,h:1,w:.38}
  const blocker={p,prev:p}
  sim.refresh([blocker])
  const gaps=new Set<number>()
  for(const stock of ['x54','x34','valmet','sparakoff'] as const){
    for(const flip of [true,false])for(const dir of [1,-1])for(const speed of [0,10]){
      for(const path of [key,'bridge'])for(const s of [75,100]){
        const t={key:path,s,stock,flip,speed}
        const fresh=create()
        fresh.refresh([blocker])
        const gap=fresh.room(t,dir)
        gaps.add(gap)
        assert.equal(sim.room(t,dir),gap)
        assert.equal(sim.blocker(t,dir),fresh.blocker(t,dir))
      }
    }
  }
  assert.ok(gaps.size>=4)
  sim.refresh([])
  assert.equal(sim.room({key,s:100,stock:'x54'}),Infinity)
})

const packedCity=fileURLToPath(new URL('../web/city/',import.meta.url))
test('a moving tram on a run with a layover keeps the next second of track clear',t=>{
  if(!['city.json','paths.rc','timetable.rc','traffic.rc'].every(f=>existsSync(packedCity+f))){
    t.skip('Requires the packed city');return
  }
  const {routes,table,ground}=load(packedCity)
  const game=new Session(routes,table,ground),time=21*3600+2*60+15
  let sent:readonly RoadTram[]=[]
  game.roads={room:()=>Infinity,advance(_dt,trams){sent=trams}}
  game.start({mode:'drive',key:'12-0',time})
  const clearance=createClearance(routes,lengths,bodySections,overlaps,a=>a.p)
  for(const key of ['13-0','13-1']){
    const run=game.traffic.find(t=>t.key===key&&t.speed&&'layover' in t.run&&t.run.layover)
    assert.ok(run,key+' moving with a layover at 21:02:15')
    const tram=sent.find(t=>t.uid===run.uid)
    assert.ok(tram)
    const bike={...routes[key].pose(tram.s+20),h:.93,w:.38}
    assert.equal(clearance.occupied({...tram,speed:0},bike),false,key+' clear now')
    assert.ok(clearance.occupied({...tram,s:tram.s+run.speed,speed:0},bike),key+' occupied in a second')
    assert.ok(clearance.occupied(tram,bike),key+' must reject the bicycle before it joins')
    assert.equal(tram.service,undefined,'the layover has no passenger departure to wait for')
  }
})

for(const jitter of [false,true])test('Fredrikinkatu clears a shared-lane turn with '+(jitter?'jittered inputs':'continuous power'),async t=>{
  if(!['city.json','paths.rc','timetable.rc','traffic.rc'].every(f=>existsSync(packedCity+f))){
    t.skip('Requires the packed city');return
  }
  const {routes,table,ground,roads}=load(packedCity),key='3-1',route=routes[key],index=17
  if(route?.stops[index]?.name!=='Fredrikinkatu'||Math.abs(route.stops[index].s-6673.072)>.01){
    t.skip('Requires the Fredrikinkatu 1.8.1 route fixture');return
  }
  const traffic=(await openRegion(packedCity,roads,ground,routes))()
  const session=new Session(routes,table,ground),start=63120
  session.roads=traffic
  session.start({mode:'drive',key,index,time:start})
  const cab=session.train
  assert.ok(cab instanceof Cab)
  const target=cab.s+850
  let seed=5162,observations=0
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  while(session.clock-start<120&&cab.s<target){
    const time=session.clock-start,dt=[1/15,1/8,1/10,1/12][Math.floor(rand()*4)]
    let power=1,brake=0,emergency=false
    if(time<18&&jitter){
      if(rand()<.035)cab.reverse()
      if(rand()<.025)cab.toggleDoors()
      power=rand()<.82?.3+.7*rand():0
      brake=rand()<.25?rand():0
      emergency=rand()<.03
    }
    if(time>=18&&cab.direction<0&&!cab.reverse()){power=0;brake=1}
    if(time>=18&&cab.open&&Math.abs(cab.speed)<=.09)cab.toggleDoors()
    loadTiles(packedCity,ground,session.pose.x,session.pose.z)
    session.advance(dt,{power,brake,emergency})
    const {parts,spec}=trainBody(route,cab.s,session.stock,cab.flip)
    const bodies=parts.map((p,j)=>({...p,h:spec.lengths[j]/2,w:spec.width/2,
      tx:-Math.sin(p.yaw),tz:-Math.cos(p.yaw)}))
    for(const a of traffic.inspect(session.pose,100)){
      assert.ok(!bodies.some(b=>overlaps(a,b)),'tram contact at '+session.clock)
      observations++
    }
  }
  assert.ok(observations>100,'the crossing was populated')
  assert.ok(cab.s>=target,'tram should clear the junction and reach the next stops: '+cab.s)
})

test('a waiting approach leaves room for a shared-lane turn after the opposing tram clears',()=>{
  // Reduced West Harbour junction. The two road turns cross both tracks.
  function track(key:string,points:Point[]){
    const length=4*(points.length-1)
    return new Route(key,{length,first:0,last:length,points,speed:points.map(()=>45),stops:[]})
  }
  const lines={
    a:track('a',[[2.7,0,.47],[4.46,0,-3.12],[5.7,0,-6.91],[6.39,0,-10.85],[6.51,0,-14.85]]),
    b:track('b',[[-9.7,0,-53.71],[-8.43,0,-49.91],[-7.17,0,-46.12],[-5.91,0,-42.32],
      [-4.67,0,-38.52],[-3.47,0,-34.7],[-2.26,0,-30.89],[-1.06,0,-27.08],[.06,0,-23.24],
      [1,0,-19.35],[1.6,0,-15.4],[1.65,0,-11.4],[1.15,0,-7.44],[.13,0,-3.57],
      [-1.39,0,.13],[-3.38,0,3.59],[-5.69,0,6.86],[-8.15,0,10]])
  }
  function street(w:number,p:Edge['p']):Edge{
    return {p,w,v:8.33,next:[[w,[p.at(-1)!,[80,0,80],p[0]]]]}
  }
  const car=[
    street(0,[[-5.76,0,-20.28],[-5.15,0,-13.36],[-6.49,0,-5.53],[3.74,0,5.26],
      [6.41,0,5.35],[10.35,0,-6.04],[10.35,0,-17.28],[8.29,0,-25.77],[-12.79,0,-90.19]]),
    street(1,[[6.11,0,6.65],[6.49,0,4.22],[-3,0,-5.15],[-5.2,0,-4.73],[-58.62,0,62.77]])
  ]
  const focus={x:0,z:0},tram={key:'b',s:15,speed:0,doors:1}
  const sim=createTraffic({version:1,modes:{car}},{surface:(_x,_z,y)=>({y})},lines,[
    {id:1,kind:'car',edge:0,s:0,speed:7.47},{id:2,kind:'car',edge:1,s:0,speed:0}
  ])
  for(let i=0;i<180;i++){
    sim.advance(.1,i<60?[tram]:[],focus)
    const [a,b]=sim.inspect(focus,100).map(p=>({...p,h:2.4,w:.97,y:0}))
    assert.ok(!overlaps(a,b),'turning cars keep physical clearance')
    if(i<60)assert.ok(b.z>5,'turn waits for the opposing tram')
  }
  const [approach,turn]=sim.inspect(focus,100)
  assert.ok(approach.x>5&&approach.z< -10&&turn.z>15,'both cars clear the junction')
})
