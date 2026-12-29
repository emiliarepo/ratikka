import test from 'node:test'
import assert from 'node:assert/strict'
import {DriverShift,dutyLegs,nextDuty,type DrivenCar,type ShiftLeg} from '../web/travel/driver-shift.js'
import {passengerRemark,shiftStatus,tripsLabel} from '../web/ui/shift-page.js'
import {Trip,type TripPages} from '../web/ui/trip/index.js'
import type {StartOptions} from '../web/travel/session.js'
import type {DutyRun} from '../web/travel/duties.js'

const leg=(key:string,start:number,line='12'):ShiftLeg=>({key,line,arrive:[start-30,start+90,start+200],depart:[start,start+110,start+240]})
const car=(over:Partial<DrivenCar>={}):DrivenCar=>({stop:-1,speed:0,doorsOpen:false,harsh:false,fast:false,slipping:false,held:false,...over})
const running=(over:Partial<DrivenCar>={})=>car({speed:9,...over})
function serve(shift:DriverShift,stop:number,arrive:number,leave:number){
  shift.observe(1,arrive,car({stop,doorsOpen:true}))
  shift.observe(1,leave,running())
}

test('a clean trip scores 100 and ends when the last doors open',()=>{
  const shift=new DriverShift([leg('a',1000)])
  serve(shift,0,980,1004)
  serve(shift,1,1090,1112)
  assert.equal(shift.done,false)
  shift.observe(1,1190,car({stop:2,doorsOpen:true}))
  assert.equal(shift.done,true)
  assert.deepEqual(shift.result(),{score:100,onTime:[3,3],doors:[3,3],smooth:100,speed:100,excused:0,signals:0,coffee:1})
})

test('time lost to traffic is forgiven, time lost by the driver is not',()=>{
  const wait=(held:boolean)=>{
    const shift=new DriverShift([leg('a',1000)])
    serve(shift,0,980,1002)
    shift.observe(300,1300,car({held}))
    serve(shift,1,1390,1412)
    return shift
  }
  assert.equal(wait(true).lateness<=120,true)
  assert.deepEqual(wait(true).result().onTime,[2,2])
  assert.deepEqual(wait(false).result().onTime,[1,2])
})

test('a wait that was made up again excuses nothing later',()=>{
  const shift=new DriverShift([leg('a',1000)])
  shift.observe(300,900,car({held:true}))
  serve(shift,0,980,1000)
  serve(shift,1,1400,1420)
  assert.deepEqual(shift.result().onTime,[1,2])
})

test('leaving early costs punctuality once, and creeping along the platform is not a second departure',()=>{
  const shift=new DriverShift([leg('a',1000)])
  serve(shift,0,900,940)
  shift.observe(1,1000,car({stop:0,doorsOpen:true}))
  shift.observe(1,1003,running())
  assert.deepEqual(shift.result().onTime,[0,1])
  assert.deepEqual(shift.result().doors,[1,1])
})

test('passed stops count against doors only, and the shared terminus counts once',()=>{
  const shift=new DriverShift([leg('a',1000),leg('b',1300,'11')])
  assert.equal(shift.onward,'b')
  serve(shift,0,980,1000)
  shift.observe(1,1100,running({stop:1}))
  shift.observe(1,1200,car({stop:2,doorsOpen:true}))
  assert.equal(shift.done,false)
  shift.turn()
  assert.deepEqual([shift.trip,shift.onward,shift.departure],[1,undefined,1300])
  shift.observe(1,1301,running())
  serve(shift,1,1390,1412)
  shift.observe(1,1500,car({stop:2,doorsOpen:true}))
  assert.equal(shift.done,true)
  assert.deepEqual(shift.result().doors,[4,5])
  assert.deepEqual(shift.result().onTime,[5,5])
})

test('hard braking counts once per brake and never while avoiding traffic',()=>{
  const shift=new DriverShift([leg('a',1000)])
  serve(shift,0,980,1000)
  shift.observe(.1,1010,running({harsh:true,held:true}))
  shift.observe(.1,1011,running())
  assert.equal(shift.result().smooth,100)
  shift.observe(.1,1012,running({harsh:true}))
  shift.observe(.1,1013,running({harsh:true}))
  const once=shift.result().smooth
  assert(once<100)
  shift.observe(.1,1014,running())
  assert.equal(shift.result().smooth,once)
})

test('a shift resumes from JSON and refuses damaged records',()=>{
  const shift=new DriverShift([leg('a',1000),leg('b',1300)])
  serve(shift,0,980,1000)
  shift.turn()
  const saved=JSON.parse(JSON.stringify(shift.save()))
  const back=DriverShift.restore(saved)
  assert(back)
  assert.deepEqual(back.save(),shift.save())
  assert.deepEqual(back.result(),shift.result())
  for(const bad of [undefined,null,{},{...saved,legs:[]},{...saved,tally:{...saved.tally,leg:2}},{...saved,tally:{...saved.tally,harsh:'1'}},
    {...saved,legs:[{...saved.legs[0],depart:[1]}]}])assert.equal(DriverShift.restore(bad),null)
})

test('duties of the asked length are found, and follow the vehicle to its next line',()=>{
  const run=(key:string,start:number,next?:DutyRun)=>({key,uid:key+start,start,arrive:[start-30,start+90,start+99],depart:[start,start+110,start+120],next}) as unknown as DutyRun
  const chain=run('13-0',2000,run('11-1',2300))
  const turns={'13-0':{to:'13-1',reverse:false}}
  const slots=[{run:run('13-0',1000),offset:0},{run:chain,offset:86400}]
  assert.equal(nextDuty(slots,1,turns),slots[0])
  assert.equal(nextDuty(slots,2,turns),slots[1])
  assert.equal(nextDuty(slots,4,turns),undefined)
  const legs=dutyLegs(chain,86400,2,{'13-0':{line:'13',serviceCount:2},'11-1':{line:'11',serviceCount:3}})
  assert.deepEqual(legs.map(l=>[l.line,l.depart.length,l.depart[0]]),[['13',2,88400],['11',3,88700]])
})

test('the driver reads one short line',()=>{
  const shift=new DriverShift([leg('a',52320),leg('b',52800)])
  shift.observe(1,52300,car({stop:0,doorsOpen:true}))
  assert.equal(shiftStatus(shift,52300),'Trip 1/2 · Leave 14:32')
  shift.observe(1,52560,running())
  assert.equal(shiftStatus(shift,52560),'Trip 1/2 · 4 min late')
  assert.equal(shiftStatus(shift,52560,'traffic'),'Trip 1/2 · Waiting for traffic')
  assert.equal(shiftStatus(shift,52560,'platform'),'Trip 1/2 · Waiting for a free platform')
  assert.equal(tripsLabel(1,2460)+'|'+tripsLabel(4,6000),'1 trip · 41 min|4 trips · 1 h 40 min')
})

test('passengers comment on what went worst',()=>{
  const fine={score:80,onTime:[9,10],doors:[10,10],smooth:90,speed:100,excused:0,signals:0,coffee:1} as const
  assert.match(passengerRemark({...fine,doors:[3,10]},0)[1],/stop go by/)
  assert.match(passengerRemark({...fine,smooth:20},0)[1],/cinnamon bun/)
  assert.match(passengerRemark({...fine,score:100},0)[1],/Nothing to report/)
})

test('each signal passed at stop costs ten points',()=>{
  const drive=(signals:number)=>{
    const shift=new DriverShift([leg('a',1000)])
    shift.observe(1,970,car({signals:3}))
    serve(shift,0,980,1004)
    shift.observe(1,1050,running({signals:3+signals}))
    serve(shift,1,1090,1112)
    shift.observe(1,1190,car({stop:2,doorsOpen:true}))
    return shift.result()
  }
  assert.deepEqual([drive(0),drive(2)].map(r=>[r.score,r.signals]),[[100,0],[80,2]])
})

function commuterShift(){
  const key='E-0',variant='E-0b'
  const routes={[key]:{line:'E',vehicle:'sm5'},[variant]:{line:'E',of:key,serviceCount:3},'E-1':{line:'E',serviceCount:3}}
  const run={...leg(variant,1000),next:leg('E-1',1300)}
  const table={turns:{},next:()=>[{run,offset:0}]}
  const starts:StartOptions[]=[]
  const pages={stage:{game:{mode:'menu',key},table,routes},directions:[{key,line:'E'}],
    app:{start:(options:StartOptions)=>starts.push(options)}}
  const trip=new Trip(pages as unknown as TripPages)
  Object.assign(trip.form,{time:900,real:false,trips:1})
  return {trip,starts}
}

test('the driver starts on the scheduled Helsinki track even when the line has several',()=>{
  const {trip,starts}=commuterShift()
  trip.act('launch',{dataset:{mode:'drive'}} as unknown as HTMLElement)
  assert.equal(starts[0].key,'E-0b')
  assert.equal(DriverShift.restore(starts[0].shift)?.leg.key,starts[0].key)
})

test('the shift planner ends the duty where the train has no drivable turn',()=>{
  const {trip}=commuterShift()
  assert.deepEqual(trip['shifts'](),[[1,tripsLabel(1,200)]])
})

test('stops that end with a jerk cost part of the smoothness',()=>{
  const ride=(jerk:number)=>{
    const shift=new DriverShift([leg('a',1000)])
    let rough=5
    for(const [stop,at] of [[0,980],[1,1090],[2,1190]]){
      shift.observe(1,at-1,running({rough}))
      rough+=jerk
      shift.observe(1,at,car({stop,doorsOpen:true,rough}))
      if(stop<2)shift.observe(1,at+22,running({rough}))
    }
    return shift.result().smooth
  }
  assert.equal(ride(0),100)
  assert.equal(ride(1),70)
})
