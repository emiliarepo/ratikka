import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Route,routesFrom,type Routes,type Point} from '../web/core/route.js'
import {Cab} from '../web/travel/drive.js'
import {Timetable} from '../web/travel/service.js'
import {dutyRoutes,DutyTable} from '../web/travel/duties.js'
import {Session,type JourneyGround} from '../web/travel/session.js'
import {drive,Separation,spacing,type Car,type RoadRoom} from '../web/travel/separation.js'

// The straight test railway has a platform along the entire boarding area.
type SeenCar = ReturnType<Separation['at']>[number]
interface JourneyTimes {date: string; trip_id: string; departures: number[]; arrivals: number[]}
const flat: Pick<JourneyGround,'spawn'|'surface'>={
  spawn:(x,z)=>({x,z,y:0}),
  surface:(x,z,y)=>({x,y,z,kind:'platform',blocked:false})
}
const ground=flat as JourneyGround
const key='12-0',other='12-1',week='2026-12-07'
function fixture(){
  const routes: Routes={},source: {week: string; routes: Record<string,JourneyTimes[]>}={week,routes:{}}
  for(const name of [key,other]){
    // Coincident geometry is deliberate. Only route chainage decides order.
    routes[name]=new Route(name,{length:700,first:25,last:675,
      points:Array.from({length:701},(_,i): Point=>[i,0,0]),speed:Array(701).fill(45),
      stops:[25,375,675].map(s=>({s,side:1 as const}))})
    source.routes[name]=[100,160,220].map(start=>({date:week,trip_id:name+'/'+start,
      arrivals:[start,start+45,start+105],departures:[start,start+60,start+105]}))
  }
  return new Timetable(routes,source)
}
test('nominal charts stay exact and a shared edge requires an explicit projection',()=>{
  const table=fixture(),q=new Separation(table,95)
  const shared=new Separation(table,95,[],(a,b)=>a.key===key&&b.key==='11-0'?b.s-500-a.s:Infinity)
  for(let time=95;time<=180;time+=.5){
    const cab={key:'11-0',s:875}
    assert.deepEqual(q.at(time,cab),table.at(time))
    shared.at(time,cab)
  }
  assert.equal(shared.held.size,1)
  assert.ok(Math.abs([...shared.held.values()][0].s-336)<.01)
})

for(const hz of [15,60]){
  test('cab braking in both gears at '+hz+' Hz',()=>{
    for(const direction of [1,-1] as const){
      const cab=new Cab(fixture().routes[key],direction===1?25:480,{direction})
      const leader={key,s:375},opposite={key:other,s:cab.s}
      let braking=false,peak=0
      for(let i=0;i<80*hz;i++){
        for(let j=0;j<120/hz;j++)drive(cab,1/120,{power:1},[leader,opposite])
        const gap=(leader.s-cab.s)*direction
        assert.ok(gap>=spacing-1e-6)
        if(cab.brake&&gap>spacing+3)braking=true
        peak=Math.max(peak,Math.abs(cab.speed))
      }
      assert.ok(braking&&peak>3)
      assert.ok(Math.abs(leader.s-cab.s)<spacing+.1)
      assert.ok(Math.abs(cab.speed)<.05)
    }
  })
  test('park, queue beyond nominal expiry, save, release and board at '+hz+' Hz',()=>{
    const table=fixture()
    let g=new Session(table.routes,table,ground)
    g.start({mode:'drive',key,index:1,time:95})
    assert(g.train instanceof Cab)
    g.train.toggleDoors()
    g.advance(.4)
    for(let i=0;i<2*hz;i++)g.advance(1/hz)
    assert.ok(g.alight())
    const ids=table.runs[key][0].map(r=>r.uid)
    const car=(i: number)=>g.traffic.find(e=>e.uid===ids[i])
    let previous=car(0)
    for(let i=0;i<190*hz;i++){
      g.advance(1/hz)
      const e=car(0)
      assert.ok(e&&e.s>=previous!.s&&e.s<=375-spacing+1e-6)
      assert.ok(e.s-previous!.s<=13/hz)
      if(e.stop<0)assert.equal(e.doors,0)
      previous=e
    }
    assert.ok(!table.at(g.clock).some(e=>e.uid===ids[0]))
    const before=ids.map((_,i)=>car(i)!.s)
    const save=JSON.parse(JSON.stringify(g.save()))
    g=new Session(table.routes,table,ground)
    g.start(save)
    for(const [i,s] of before.entries()){
      assert.equal(s,car(i)!.s)
      assert.ok(Math.abs(s-(375-(i+1)*spacing))<.01)
      assert.equal(car(i)!.stop,-1)
      assert.equal(car(i)!.speed,0)
    }
    assert.ok(g.boardable()?.parked)
    assert.ok(g.board())
    assert(g.train instanceof Cab)
    g.train.toggleDoors()
    previous=car(0)
    for(let i=0;i<25*hz&&car(0)!.doors<.9;i++){
      g.advance(1/hz,{power:1})
      const e=car(0)
      assert.ok(e&&e.speed<=previous!.speed+1.201/hz)
      assert.ok(e.s>=previous!.s&&e.s-previous!.s<=13/hz)
      assert.ok(e.s-car(1)!.s>=spacing-1e-5)
      previous=e
    }
    assert.equal(car(0)!.stop,1)
    assert.ok(car(0)!.doors>.8)
    // Select the live vehicle through the same options as the map.
    g.start({mode:'ride',key,rideId:ids[0],offset:0,time:g.clock})
    assert.equal(g.train.s,375)
    assert.ok(g.alight())
    assert.equal(g.boardable()?.uid,ids[0])
    assert.ok(g.board())
    assert.equal(g.train.stop,1)
    assert.equal(g.finished,false)
    for(let i=0;i<30*hz;i++)g.advance(1/hz)
    assert.ok(g.train.s>375&&g.train.s<675)
    assert.equal(g.train.s,car(0)!.s)
    assert.ok(g.takeOver())
    assert.equal(car(0),undefined)
  })
}

for(const hz of [15,60])test('trams roll out under a dead wire, hold their place and go on after it at '+hz+' Hz',()=>{
  const table=fixture(),g=new Session(table.routes,table,ground)
  g.start({mode:'ride',key,rideId:table.runs[key][0][0].uid,offset:0,time:100})
  const trams=()=>g.traffic.filter(e=>e.key===key).sort((a,b)=>b.s-a.s)
  let last=new Map<string,{s:number;speed:number}>()
  const pass=(seconds:number)=>{
    for(let i=0;i<seconds*hz;i++){
      g.advance(1/hz)
      const now=trams()
      for(const [i,e] of now.entries()){
        const was=last.get(e.uid)
        if(was){
          assert.ok(e.s>=was.s-1e-6&&e.s-was.s<=13/hz)
          if(g.dead)assert.ok(e.speed<=was.speed+1e-6)
        }
        if(i)assert.ok(now[i-1].s-e.s>=spacing-1e-3)
      }
      last=new Map(now.map(e=>[e.uid,{s:e.s,speed:e.speed}]))
    }
  }
  while(!(trams()[0]?.speed>8))pass(1)
  const before=trams()[0]
  g.dead=true
  pass(1)
  assert.ok(trams()[0].s>before.s+5)
  pass(70)
  const stands=trams().map(e=>e.s)
  assert.ok(trams().every(e=>!e.speed))
  assert.ok(stands[0]>before.s+20)
  pass(10)
  assert.deepEqual(trams().slice(-stands.length).map(e=>e.s),stands)
  g.dead=false
  pass(20)
  assert.ok(trams().some((e,i)=>e.s>stands[i]+10))
})

const dir=new URL('../web/city/',import.meta.url)
if(existsSync(new URL('paths.rc',dir))){
  const rc=(name: string)=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',dir))).toString())
  const paths=rc('paths'),routes=dutyRoutes(routesFrom(paths),paths.turns)
  const table=new DutyTable(routes,rc('timetable'),paths.turns)
  for(const name of [key,other])test(name+' waits outside a linked berth and changes runs once',()=>{
    const run=table.runs[name][0].find(r=>r.next&&r.start>39000)
    assert(run?.next)
    const end=run.arrive.at(-1)!,q=new Separation(table,end-55)
    const own={key:run.next.key,s:routes[run.next.key].first}
    q.at(end-55,own)
    const held=q.at(end+45,own).find(e=>e.uid===run.vehicle)
    assert(held)
    assert.equal(held.key,name)
    assert.equal(held.doors,0)
    assert.ok(routes[name].last-held.s>=spacing-1e-5)
    let e=held
    for(let i=1;i<=600&&e.key===name;i++){
      const rows: SeenCar[]=q.at(end+45+i/15,null).filter(x=>x.uid===run.vehicle)
      assert.equal(rows.length,1)
      e=rows[0]
    }
    assert.equal(e.run,run.next)
    assert.equal(e.stop,0)
    assert.equal(e.s,own.s)
    assert.equal(e.flip,run.next.flip)
  })
  for(const name of [key,other])for(const hz of [15,60]){
    test(name+' HSL week, manual hold and release at '+hz+' Hz',()=>{
      const route=routes[name],index=5,s=route.stops[index].s
      for(let day=0;day<7;day++){
        const run=table.runs[name][day].find(r=>r.start>39000)
        assert(run)
        const g=new Session(routes,table,ground)
        g.start({mode:'drive',key:name,index,time:day*86400+run.arrive[index]-45})
        const behind=()=>g.traffic.find(e=>e.uid===run.vehicle)
        for(let i=0;i<55*hz;i++){
          g.advance(1/hz)
          const e=behind()
          assert.ok(e&&e.s<=s-spacing+1e-6&&e.key===name)
          if(e.stop<0)assert.equal(e.doors,0)
        }
        assert.ok(Math.abs(behind()!.s-s+spacing)<.01)
        assert.equal(behind()!.speed,0)
        for(let i=0;i<20*hz;i++)g.advance(1/hz,{power:1})
        assert.equal(behind()!.stop,index)
        assert.ok(behind()!.doors>.8)
      }
    })
  }
}

test('waiting advances a queue, a clock seek to another week resets it',()=>{
  const table=fixture(),q=new Separation(table,95),own={key,s:375}
  q.at(95,own)
  const queue=q.at(285,own)
  assert.equal(q.held.size,3)
  for(const [i,e] of queue.filter(e=>e.key===key).sort((a,b)=>b.s-a.s).entries()){
    assert.ok(Math.abs(e.s-(375-spacing*(i+1)))<.01)
    assert.equal(e.doors,0)
  }
  assert.deepEqual(q.at(7*86400+120,own),table.at(7*86400+120))
  assert.equal(q.held.size,0)
})

test('road priority requires a real request to move with clear track',()=>{
  const table=fixture(),cab=new Cab(table.routes[key],25)
  const road:RoadRoom=()=>0
  const claims:{uid?:string;dir:number}[]=[]
  road.claim=(car,dir)=>claims.push({uid:car.uid,dir})
  drive(cab,.01,{},[],undefined,road)
  drive(cab,.01,{power:1,brake:1},[],undefined,road)
  drive(cab,.01,{power:1,emergency:true},[],undefined,road)
  drive(cab,.01,{power:1},[{key,s:25+spacing}],undefined,road)
  assert.equal(claims.length,0)
  drive(cab,.01,{power:1},[],undefined,road)
  assert.deepEqual(claims,[{uid:'own',dir:1}])
  claims.length=0
  assert.equal(cab.toggleDoors(),'opening')
  for(let i=0;i<240;i++)drive(cab,1/60,{power:1},[],undefined,road)
  assert.equal(claims.length,0)
  assert.equal(cab.toggleDoors(),'closing')
  for(let i=0;i<300&&(cab.doors||cab.interlock);i++){
    drive(cab,1/60,{power:1},[],undefined,road)
    assert.equal(claims.length,0)
  }
  drive(cab,1/60,{power:1},[],undefined,road)
  assert.equal(claims.length,1)
})

test('a scheduled road claim follows the waiting duty and clears at the next berth',()=>{
  const table=fixture(),q=new Separation(table,95),uid=table.runs[key][0][0].uid
  let held=false,reached=false,requests=0
  const road:RoadRoom=car=>car.uid===uid&&!held?Math.max(0,175-car.s):Infinity
  road.claim=(car,dir)=>{
    assert.equal(car.uid,uid)
    assert.equal(dir,1)
    assert.ok(!held&&car.s>=173)
    requests++
    if(car.speed===0)held=true
  }
  for(let i=0;i<70*15;i++){
    const t=q.at(95+i/15,null,null,road).find(e=>e.uid===uid)
    if(t&&t.stop===1&&t.doors>.9)reached=true
  }
  assert.ok(requests>1&&held&&reached)
})

for(const hz of [15,60]){
  test('a scheduled car waits for physical clearance and completes the next stop at '+hz+' Hz',()=>{
    const table=fixture(),q=new Separation(table,95),id=table.runs[key][0][0].uid
    let blocked=true,alarms=0,served=false,last:SeenCar|undefined
    const road:RoadRoom=e=>e.key===key&&blocked?Math.max(0,175-e.s):Infinity
    road.onStall=car=>{if(car.uid===id)alarms++}
    for(let i=0;i<195*hz;i++){
      blocked=i<110*hz
      const car=q.at(95+i/hz,null,null,road).find(e=>e.uid===id)
      if(!car)continue
      if(last)assert.ok(car.s>=last.s&&car.s-last.s<=13/hz)
      if(blocked)assert.ok(car.s<=175.00001,'entered an occupied crossing')
      if(i===109*hz){
        assert.ok(Math.abs(car.s-175)<.001)
        assert.equal(car.speed,0)
        assert.equal(car.doors,0)
        assert.equal(alarms,1)
      }
      if(car.stop===1&&car.doors>.9)served=true
      last=car
    }
    assert.ok(served)
    assert.equal(alarms,1)
  })
  test('a cab stays outside a blocked lane in both directions at '+hz+' Hz',()=>{
    for(const dir of [1,-1] as const){
      const cab=new Cab(fixture().routes[key],300)
      cab.direction=dir
      const road:RoadRoom=()=>0
      let alarms=0,serving=true
      road.onStall=()=>alarms++
      road.yielding=()=>serving
      const hold=(seconds:number)=>{
        for(let i=0;i<seconds*hz;i++)drive(cab,1/hz,{power:1},[],undefined,road)
        assert.equal(cab.s,300)
      }
      hold(50)
      serving=false
      hold(28)
      assert.equal(alarms,0)
      hold(70)
      assert.equal(alarms,1)
      for(let i=0;i<6*hz;i++)drive(cab,1/hz,{power:1},[],undefined,()=>Infinity)
      assert.ok(dir*(cab.s-300)>1)
    }
  })
  test('accelerated passenger time keeps the same road bound at '+hz+' Hz',()=>{
    const table=fixture(),q=new Separation(table,95),id=table.runs[key][0][0].uid
    const road:RoadRoom=e=>Math.max(0,175-e.s)
    q.at(95,null,null,road)
    for(let i=1;i<=38;i++){
      const time=95+i*2
      const car=q.at(time,null,null,road).find(e=>e.uid===id)
      assert.ok(car&&car.s<=175.00001,'stepped through an obstruction when time advanced')
    }
    const car=q.at(171+1/hz,null,null,road).find(e=>e.uid===id)
    assert.ok(car&&Math.abs(car.s-175)<.001)
  })
  test('a road timeout never releases a tram leader or replaces driver input at '+hz+' Hz',()=>{
    const cab=new Cab(fixture().routes[key],25)
    const hold=(secs: number,cmd: Parameters<typeof drive>[2],traffic: Car[]=[],road: RoadRoom=()=>0)=>{
      for(let i=0;i<secs*hz;i++)drive(cab,1/hz,cmd,traffic,undefined,road)
    }
    hold(35,{})
    hold(29,{power:1})
    assert.equal(cab.s,25)
    assert.equal(cab.toggleDoors(),'opening')
    hold(35,{power:1})
    assert.equal(cab.doors,1)
    assert.equal(cab.s,25)
    assert.equal(cab.toggleDoors(),'closing')
    hold(31,{power:1})
    assert.equal(cab.doors,0)
    assert.equal(cab.s,25,'closing and interlock count towards the timeout')
    hold(2,{emergency:true,power:1})
    hold(31,{power:1},[{key,s:25+spacing}])
    assert.equal(cab.s,25)
    hold(29,{power:1})
    assert.equal(cab.s,25)
    hold(12,{power:1},[{key,s:25+spacing+5}])
    assert.equal(cab.s,25)
    hold(12,{power:1},[{key,s:25+spacing+5}],()=>Infinity)
    assert.ok(cab.s>28&&cab.s<=30)
  })
}

for(const hz of [15,60])test('late arrivals use spare dwell once and keep a full door cycle at '+hz+' Hz',()=>{
  const table=fixture(),run=table.runs[key][0][0]
  run.depart[1]=run.arrive[1]+36
  const arrival=run.arrive[1],time=arrival+30
  const q=new Separation(table,time,[{id:run.uid,offset:0,local:arrival,speed:0}])
  for(let i=0;i<15*hz;i++){
    const e=q.at(time+i/hz).find(e=>e.uid===run.uid)
    assert(e)
    const elapsed=i/hz
    if(elapsed<14)assert.equal(e.stop,1)
    if(elapsed>14.1)assert.ok(e.s>375)
    if(elapsed>2&&elapsed<10)assert.equal(e.doors,1)
    if(elapsed>12.5)assert.equal(e.doors,0)
  }
})

test('origin recovery respects both the boarding minimum and the timetable',()=>{
  const table=fixture(),run=table.runs[key][0][0]
  run.arrive[0]=run.start-60
  for(const delay of [5,50]){
    const time=run.arrive[0]+delay
    const q=new Separation(table,time,[{id:run.uid,offset:0,local:run.arrive[0],speed:0}])
    const departure=Math.max(time+25,run.start)
    for(let i=0;i<=(departure-time+1)*15;i++){
      const now=time+i/15
      const car=q.at(now).find(e=>e.uid===run.uid)
      assert(car)
      if(now<departure)assert.equal(car.stop,0)
      if(now>departure+.1)assert.ok(car.speed>0)
      if(now>time+2&&now<departure-4)assert.equal(car.doors,1)
    }
  }
})

for(const hz of [15,60]){
  test('fleet selection preserves every stalled movement and alarm at '+hz+' Hz',()=>{
    const table=fixture(),id=table.runs[key][0][0].uid
    const replay=(assigned:boolean)=>{
      const q=new Separation(table,95),alarms:number[]=[],trace:number[]=[]
      let frame=0
      if(assigned)q.stockFor=e=>e.uid===id?'valmet':'x54'
      const road:RoadRoom=e=>e.uid===id&&frame<75*hz?Math.max(0,175-e.s):Infinity
      road.onStall=e=>{
        assert.equal(e.uid,id)
        assert.equal(e.stock,assigned?'valmet':undefined)
        alarms.push(frame)
      }
      for(;frame<100*hz;frame++){
        const car=q.at(95+frame/hz,null,null,road).find(e=>e.uid===id)
        assert.ok(car)
        trace.push(car.s,car.speed,car.doors)
      }
      assert.equal(alarms.length,1)
      assert.ok(trace.at(-3)!>175)
      return {alarms,trace,queue:q.save()}
    }
    assert.deepEqual(replay(true),replay(false))
  })
}
