import test from 'node:test'
import assert from 'node:assert/strict'
import {Route,type Point} from '../web/core/route.js'
import {Session} from '../web/travel/session.js'
import {Timetable} from '../web/travel/service.js'

const key='12-0',week='2026-12-07',length=1500
const route=new Route(key,{length,first:60,last:1440,points:Array.from({length:length+1},(_,i):Point=>[i,0,0]),
  speed:Array(length+1).fill(40),stops:[60,700,1440].map(s=>({s,side:1 as const}))})
const routes={[key]:route}
interface Step {dt:number;clock:number;own:number;ahead:number}
/** Rides the second of two trams on a straight line past roads that only take notes. */
function ride(rate:number,frame:number,seconds:number){
  const table=new Timetable(routes,{week,routes:{[key]:[100,160].map(t=>({date:week,trip_id:'trip-'+t,arrivals:[t,t+80,t+170],departures:[t+5,t+100,t+170]}))}})
  const game=new Session(routes,table),steps:Step[]=[],refresh=game.refresh.bind(game),worked:number[]=[]
  game.start({mode:'ride',key,index:0,time:161})
  game.roads={room:Object.assign(()=>Infinity,{}),advance:(dt,trams,_focus,clock)=>{
    const own=trams.find(t=>t.uid===game.controlled),ahead=trams.find(t=>t.uid!==game.controlled)
    steps.push({dt,clock:clock!,own:own!.s,ahead:ahead?.s??NaN})
  }}
  let refreshed=0
  game.refresh=()=>{refreshed++;refresh()}
  game.rate=rate
  const from=game.clock
  while(game.clock<from+seconds-1e-6){
    refreshed=0
    game.advance(frame)
    worked.push(refreshed)
  }
  return {game,steps,from,most:Math.max(...worked),frames:worked.length}
}

test('at 8x the roads still take every tenth of a second, and see the trams where they are then',()=>{
  const slow=ride(1,.1,60),fast=ride(8,.05,60)
  assert.equal(slow.steps.length,600)
  assert.equal(fast.steps.length,600)
  assert.equal(fast.frames,150)
  for(const [i,a] of slow.steps.entries()){
    const b=fast.steps[i]
    assert.ok(b.dt<=.1+1e-9)
    assert.ok(Math.abs(a.clock-b.clock)<1e-6)
    // Between two frames a tram is taken to keep its speed.
    assert.ok(Math.abs(a.own-b.own)<.05,`own tram at ${a.clock}: ${a.own} and ${b.own}`)
    assert.ok(Number.isNaN(a.ahead)&&Number.isNaN(b.ahead)||Math.abs(a.ahead-b.ahead)<.05)
  }
  assert.ok(Math.abs(slow.game.train.s-fast.game.train.s)<.01)
})

test('a fast ride works out the trams once a frame, and a slow frame does not cost the next one more',()=>{
  assert.equal(ride(8,1/24,30).most,1)
  const {most,steps,frames}=ride(8,.35,30)
  assert.equal(most,2)
  assert.ok(steps.length/frames<=8)
})
