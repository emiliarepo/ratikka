// Private plan-view feasibility model. It does not implement operator
// signalling, imported height or a publicly boardable station.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {dwell as boarding,flight,week} from '../web/travel/metro/service.js'
import {M300_LENGTH} from '../web/vehicles/m300/index.js'

type Point=readonly [number,number]
type Span=readonly [number,number]
type Access='through'|'drop-off only'|'pick-up only'
interface Event {id:string;line:'M1'|'M2';direction:0|1;access:Access;arrive:number;depart:number}
export interface Source {
  schema:1;status:'plan-only-unverified-height-no-public-access'
  westApproach:Point[];eastApproach:Point[];reverse:Point
  westMainConflict:Span;eastMainConflict:Span
  holding:{west:number;east:number;eastRelease:number}
  clearance:{entryAgainstEntireEast:number;reverseAfterEastRelease:number}
  facts:{behindFork:number;aheadOfBuffer:number}
  events:Event[]
}

function path(points:Point[]){
  assert.ok(points.length>=3&&points.every(p=>p.length===2&&p.every(Number.isFinite)))
  const cumulative=[0]
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i], [u,v]=points[i-1]
    const len=Math.hypot(x-u,z-v)
    assert.ok(len>.001)
    cumulative.push(cumulative[i-1]+len)
  }
  const length=cumulative.at(-1)!
  function pose(s:number){
    const i=Math.max(1,cumulative.findIndex(t=>t>=s))
    const [x,z]=points[i-1], [u,v]=points[i]
    const span=cumulative[i]-cumulative[i-1],part=(s-cumulative[i-1])/span
    return {x:x+(u-x)*part,z:z+(v-z)*part}
  }
  return {length, pose(s:number){
    const at=Math.max(0,Math.min(length,s))
    const p=pose(at),a=pose(Math.max(0,at-2)),b=pose(Math.min(length,at+2))
    return {...p,yaw:Math.atan2(b.x-a.x,b.z-a.z)}
  }}
}
type Axis=ReturnType<typeof path>
function leg(axis:Axis,a:number,b:number){
  const maxSpeed=14,acceleration=1.2,length=b-a
  const top=Math.min(maxSpeed,Math.sqrt(length*acceleration))
  const seconds=Math.ceil(length/top+top/acceleration)
  const travel=flight(length,seconds,maxSpeed)
  function timeAt(s:number){
    let lo=0,hi=seconds
    for(let i=0;i<32;i++){
      const m=(lo+hi)/2
      if(a+travel(m).s<s)lo=m
      else hi=m
    }
    return hi
  }
  function frame(t:number){
    const {s,speed}=travel(t)
    return {...axis.pose(a+s),s:a+s,speed}
  }
  return {seconds,timeAt,frame}
}
export interface Duty {
  id:string;incoming:string;outgoing:string;arrive:number;depart:number
  starts:[number,number,number,number];late:number;arrivalHold:number
}
function intersect(a:Span,b:Span){return a[0]<b[1]&&b[0]<a[1]}
function fits(span:Span,length:number){return span.length===2&&span[0]>=0&&span[0]<span[1]&&span[1]<=length+.002}
export const cabChange=35
// Conservative plan-only allowance after the public departure. The replay
// still keeps the main leased until the active occupant is explicitly clear.
export const modeledTailClear=30
export function planTapiola(source:Source){
  assert.equal(source.schema,1)
  assert.equal(source.status,'plan-only-unverified-height-no-public-access')
  const west=path(source.westApproach),east=path(source.eastApproach)
  assert.ok(west.length>400&&east.length>400)
  const pivotWest=west.pose(west.length),pivotEast=east.pose(0)
  assert.ok(Math.hypot(pivotWest.x-pivotEast.x,pivotWest.z-pivotEast.z)<.001)
  assert.ok(Math.hypot(pivotWest.x-source.reverse[0],pivotWest.z-source.reverse[1])<.001)
  assert.ok(Math.cos(pivotEast.yaw-pivotWest.yaw)<-.999,'same track, opposite cab')
  assert.ok(source.facts.behindFork>3&&source.facts.aheadOfBuffer>3)
  assert.ok(source.clearance.entryAgainstEntireEast>=3.2&&source.clearance.reverseAfterEastRelease>=3.5)
  assert.ok(fits(source.westMainConflict,west.length)&&fits(source.eastMainConflict,east.length))
  const {west:w,east:e,eastRelease}=source.holding
  assert.ok(source.westMainConflict[1]<w&&w<west.length-M300_LENGTH)
  assert.ok(0<e&&e<source.eastMainConflict[0]&&source.eastMainConflict[0]<eastRelease&&eastRelease<east.length)
  const motions=[leg(west,0,w),leg(west,w,west.length),leg(east,0,e),leg(east,e,east.length)] as const
  const [approach,into,back,merge]=motions.map(l=>l.seconds)
  // Block the next west move through the fork until the prior east
  // train's entire swept path is clear, not just its front axle.
  const release=Math.ceil(motions[3].timeAt(eastRelease))
  const ids=new Set<string>()
  for(const event of source.events){
    assert.ok(typeof event.id==='string'&&!ids.has(event.id)&&Number.isSafeInteger(event.arrive)
      &&event.arrive>=0&&Number.isSafeInteger(event.depart)&&event.depart>=event.arrive&&event.depart<=week+3600)
    ids.add(event.id)
    assert.ok((event.line==='M1'||event.line==='M2')&&(event.direction===0||event.direction===1))
    assert.ok(event.access==='through'||(event.line==='M2'&&
      (event.direction===1?event.access==='drop-off only':event.access==='pick-up only')))
  }
  const arrivals=source.events.filter(c=>c.access==='drop-off only').sort((a,b)=>a.arrive-b.arrive)
  const departures=source.events.filter(c=>c.access==='pick-up only').sort((a,b)=>a.depart-b.depart)
  assert.ok(arrivals.length&&arrivals.length===departures.length,'unmatched terminal timetable')
  let entryClear=-Infinity,pocketClear=-Infinity,exitClear=-Infinity
  const duties=arrivals.map((a,i):Duty=>{
    const d=departures[i],board=d.depart-boarding
    assert.ok(d.depart>a.arrive,'ordering does not provide a weekly duty pairing')
    const started=Math.max(a.arrive+boarding,entryClear)
    const entering=Math.max(started+approach,pocketClear)
    const reversing=Math.max(entering+into+cabChange,exitClear,board-merge-back)
    const merging=Math.max(board-merge,reversing+back)
    entryClear=entering+into
    pocketClear=merging+release
    exitClear=merging+merge
    return {id:a.id+' > '+d.id,incoming:a.id,outgoing:d.id,arrive:a.arrive,depart:d.depart,
      starts:[started,entering,reversing,merging],late:merging+merge-board,
      arrivalHold:started-a.arrive-boarding}
  })
  assert.ok(exitClear<duties[0].starts[0]+week,'turnback crosses the repeat boundary')
  const through=source.events.filter(c=>c.access==='through')
  // An intentionally broad simulated service window around a main-line
  // call. These are not real signal blocks/timing and grant no authority
  // if a live through train is still occupying the protected corridor.
  function conflicts(duty:Duty){
    const westLock:Span=[duty.starts[0],duty.starts[0]+approach]
    const eastLock:Span=[duty.starts[3],Math.max(duty.starts[3]+merge,duty.depart)+modeledTailClear]
    return through.filter(c=>{
      const lock=c.direction===1?westLock:eastLock
      return [-week,0,week].some(cycle=>intersect(lock,[c.arrive+cycle-60,c.depart+cycle+60]))
    }).map(c=>c.id)
  }
  const clashes=duties.flatMap(d=>conflicts(d).map(through=>({duty:d.id,through})))
  return {motions,duties,clashes,eastRelease,release,throughCalls:through,
    through:{east:through.filter(c=>c.direction===0).length,west:through.filter(c=>c.direction===1).length,
      exceptionalM2:through.filter(c=>c.line==='M2').length}}
}
export type Plan=ReturnType<typeof planTapiola>

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const file=process.argv[2]??'.local/tapiola-turnback-plan.json'
  const plan=planTapiola(JSON.parse(readFileSync(file,'utf8')) as Source)
  console.log(JSON.stringify({pairs:plan.duties.length,through:plan.through,
    westHolds:plan.duties.filter(d=>d.arrivalHold).length,eastDelay:plan.duties.filter(d=>d.late).length,
    conflicts:plan.clashes.length,firstClash:plan.clashes[0],durations:plan.motions.map(l=>l.seconds),
    earliestSafeForkRelease:plan.release}))
  if(plan.clashes.length||plan.duties.some(d=>d.late||d.arrivalHold))process.exitCode=1
}
