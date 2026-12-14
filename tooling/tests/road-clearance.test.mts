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

type Start=NonNullable<Parameters<typeof createTraffic>[3]>[number]
function permutations<T>(items:readonly T[]):T[][]{
  return items.length===0?[[]]:items.flatMap((first,j)=>
    permutations(items.filter((_,k)=>k!==j)).map(rest=>[first,...rest]))
}

interface Approach {
  kind:Start['kind']
  path:Point[]
  speed:number
  cleared:(p:{x:number;z:number})=>boolean
}

// Replay the same approaches in every input order. Compare all interpolated
// frames, including stopped actors, rather than only the departure order.
function junction(approaches:Approach[],seconds:number){
  const modes:Record<Start['kind'],Edge[]>={car:[],cycle:[],bus:[]}
  const starts=approaches.map(({kind,path,speed},i)=>{
    const edge=modes[kind].length
    modes[kind].push({w:i+1,v:5,p:path,next:[[edge,[path.at(-1)!,[170,0,170],path[0]]]]})
    return {kind,edge,s:0,id:i+1,speed}
  })
  let reference:number[][]|undefined
  for(const order of permutations(starts)){
    const sim=createTraffic({version:1,modes},ground,{},order)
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
      for(const [j,p] of bodies.entries())for(const q of bodies.slice(0,j))assert.ok(!overlaps(p,q),'junction contact')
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
