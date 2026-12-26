import {NightWork} from '../web/vehicles/workcars/night-work.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Route,type Routes} from '../web/core/route.js'
import {Timetable,type Trip} from '../web/travel/service.js'
import {DutyTable} from '../web/travel/duties.js'
import {Separation} from '../web/travel/separation.js'
import {Session} from '../web/travel/session.js'
import {isWork} from '../web/vehicles/stock.js'
import {WorkCars,CLEAR,OUT_OF_SIGHT} from '../web/travel/workcars.js'
import {workSections,workSpecs} from '../web/vehicles/workcars/spec.js'

const week='2026-12-14',DAY=86400
const days=Array.from({length:7},(_,i)=>new Date(Date.parse(week)+i*DAY*1000).toISOString().slice(0,10))
/** Two lines of 5 km. Line 15 turns back on the spot, line 6 has loops. */
function fixture(works:boolean,season='winter'){
  const routes:Routes={},source:{week:string;routes:Record<string,Trip[]>}={week,routes:{}}
  const lay=(key:string,z:number,forward:boolean)=>{
    routes[key]=new Route(key,{length:5200,first:60,last:5100,line:key.split('-')[0],destination:key,
      points:Array.from({length:521},(_,i)=>[forward?i*10:5200-i*10,0,z]),speed:Array(521).fill(40),
      stops:[60,2500,5100].map((s,i)=>({code:key+i,s,side:1 as const}))})
    source.routes[key]=days.flatMap(date=>Array.from({length:58},(_,i)=>{
      const t=5*3600+i*1200+(forward?0:500)
      return {date,trip_id:date+key+i,arrivals:[t,t+330,t+680],departures:[t,t+350,t+680]}
    }))
  }
  lay('6-0',0,true);lay('6-1',4,false);lay('15-0',900,true);lay('15-1',904,false)
  const table=new Timetable(routes,source)
  const turns={'6-0':{to:'6-1',reverse:false},'6-1':{to:'6-0',reverse:false},
    '15-0':{to:'15-1',reverse:true},'15-1':{to:'15-0',reverse:true}}
  const cars=new WorkCars({routes,charts:table.charts,runs:table.runs,turns})
  cars.season=season
  return Object.assign(table,{turns,works:works?cars:undefined,cars})
}

test('a night always has the same maintenance cars, and each has its season and line',()=>{
  const a=fixture(true).cars,b=fixture(true).cars
  const row=(cars:WorkCars,night:number,winter:boolean)=>cars.plan(night,winter).map(r=>[r.uid,r.key,r.start,r.flip,r.next?.uid])
  assert.deepEqual(row(a,1,true),row(b,1,true))
  assert.notDeepEqual(row(a,1,true),row(a,2,true))
  const winter=a.plan(1,true),bare=a.plan(1,false)
  assert.deepEqual([...new Set(winter.map(r=>r.number))].sort(),[2010,2012,2122,2123,2282])
  assert.deepEqual([...new Set(bare.map(r=>r.work.job))],['grind'])
  for(const r of winter)assert.equal(r.key.startsWith('15'),r.work.stock==='ananas')
  // Only the car with two cabs goes straight back.
  assert.ok(winter.some(r=>r.flip))
  assert.ok(winter.every(r=>!r.flip||r.work.stock==='ananas'))
})

test('maintenance cars keep clear of every scheduled tram and of each other',()=>{
  const {cars,charts,runs}=fixture(true)
  for(const winter of [true,false]){
    const plan=cars.plan(1,winter)
    assert.ok(plan.length>5)
    for(const run of plan)for(let t=run.arrive[0];t<run.arrive[1];t+=20){
      const {s,doors,stop}=charts[run.key].sample(run,t)
      assert.deepEqual([doors,stop],[0,-1])
      for(const d of [0,1,2])for(const tram of runs[run.key][d])for(const at of [t-CLEAR+5,t,t+CLEAR-5]){
        const e=charts[run.key].sample(tram,at-(d-1)*DAY)
        if(e.active)assert.ok(Math.abs(e.s-s)>5,run.uid+' meets '+tram.uid)
      }
      for(const other of plan)if(other!==run&&other.key===run.key&&t>other.arrive[0]&&t<other.arrive[1])
        assert.ok(Math.abs(charts[run.key].sample(other,t).s-s)>30,run.uid+' meets '+other.uid)
    }
  }
})

test('scheduled trams run exactly as before, at 15 and 60 Hz',()=>{
  const start=DAY+22.6*3600,ends:unknown[]=[]
  for(const hz of [15,60]){
    const plain=new Separation(fixture(false),start),busy=new Separation(fixture(true),start)
    let met=0
    for(let i=0;i<=1500*hz;i++){
      const t=start+i/hz,a=plain.at(t),b=busy.at(t)
      met=Math.max(met,b.length-a.length)
      const trams=b.filter(e=>!e.run.work)
      assert.equal(trams.length,a.length)
      for(const [j,e] of trams.entries())assert.ok(e.uid===a[j].uid&&e.s===a[j].s&&e.doors===a[j].doors)
    }
    assert.ok(met>=2)
    ends.push(busy.at(start+1500).filter(e=>e.run.work).map(e=>[e.uid,e.s.toFixed(6)]))
  }
  assert.deepEqual(ends[0],ends[1])
})

test('nobody sees a maintenance car appear or vanish',()=>{
  const start=DAY+21*3600
  for(const x of [100,2600,5100]){
    const table=fixture(true),cars=table.cars
    cars.eye={x,z:10}
    const traffic=new Separation(table,start),seen=new Map<string,number>()
    const far=(e:{key:string;s:number})=>{const p=table.routes[e.key].pose(e.s);return Math.hypot(p.x-x,p.z-10)}
    let passed=0
    for(let t=start;t<DAY+29*3600;t+=1){
      const now=traffic.at(t).filter(e=>e.run.work)
      for(const e of now){
        if(!seen.has(e.uid)&&t>start)assert.ok(far(e)>OUT_OF_SIGHT-15,e.uid+' appears at '+far(e))
        if(far(e)<100)passed++
      }
      for(const [uid,d] of seen)if(!now.some(e=>e.uid===uid))assert.ok(d>OUT_OF_SIGHT-15,uid+' vanishes at '+d)
      seen.clear()
      for(const e of now)seen.set(e.uid,far(e))
    }
    assert.ok(passed>0)
  }
})

test('a saved queue brings a delayed maintenance car back',()=>{
  const table=fixture(true),run=table.cars.plan(1,true)[0],local=run.start+200
  const again=new Separation(table,DAY+local+30,[{id:run.uid,offset:DAY,local,speed:0}])
  assert.equal(again.held.get(run.uid)?.run.uid,run.uid)
  assert.equal(new Separation(fixture(false),DAY+local,[{id:run.uid,offset:DAY,local,speed:0}]).held.size,0)
})

test('nobody boards a maintenance car, not even at a stop',()=>{
  const table=fixture(true),run=table.cars.plan(1,true)[0]
  const t=run.start+run.through.leg.timeAt(2500,run.through.duration),p=table.routes[run.key].pose(2500)
  const game=new Session(table.routes,table,{spawn:(x,z)=>({x,z,y:.27}),
    move:()=>assert.fail('Nobody walks here'),surface:()=>assert.fail('Fixture should not sample terrain')})
  game.start({mode:'walk',key:run.key,time:DAY+t,point:{x:p.x,z:p.z+2}})
  const car=game.traffic.find(e=>e.uid===run.uid)
  assert.ok(car&&isWork(car.stock))
  assert.equal(game.boardable(),null)
  assert.equal(game.board(car),false)
})

test('each car sits on the track in both directions and through its own turns',()=>{
  const bend=new Route('15-0',{length:200,first:0,last:200,line:'15',destination:'',stops:[],speed:Array(201).fill(20),
    points:Array.from({length:201},(_,i)=>[40*Math.sin(i/40),0,40*Math.cos(i/40)])})
  for(const stock of ['sf50','harja','ananas'] as const)for(const flip of [false,true]){
    const parts=workSections(bend,100,stock,flip)
    assert.equal(parts.length,workSpecs[stock].lengths.length)
    for(const p of parts)assert.ok(Math.abs(Math.hypot(p.x,p.z)-40)<1.1)
    const mid=bend.pose(100),nose=-Math.sin(parts[0].yaw)*mid.tx-Math.cos(parts[0].yaw)*mid.tz
    assert.equal(nose>0,!flip)
  }
})

for(const tool of ['brush','grind'] as const)for(const hz of [15,60]){
  test(tool+' counts each metre only at working speed, '+hz+' Hz',()=>{
    const shift=new NightWork(tool,0,100)
    shift.advance(10,3)
    shift.on=true
    shift.advance(20,6)
    shift.advance(25,1)
    assert.equal(shift.covered,0)
    for(let i=1;i<=10*hz;i++)shift.advance(25+3*i/hz,3)
    assert.equal(shift.covered,30)
    shift.advance(25,-3)
    assert.equal(shift.covered,30)
    shift.advance(97,3)
    assert.equal(shift.done,false)
    shift.advance(97,0)
    assert.equal(shift.done,true)
    assert.equal(shift.working,false)
    assert.match(shift.status,/72 of 100 m/)
  })
}

test('the maintenance window ends even if the driver leaves the tram standing',()=>{
  const shift=new NightWork('brush',0,400)
  shift.advance(0,0,600)
  assert.equal(shift.done,true)
  assert.match(shift.status,/Time up/)
})
