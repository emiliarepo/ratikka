// The compiler says which run each train makes next. In between it stands at the platform.
import {finite,list} from '../core/rc.js'
import type {DutyRun} from './duties.js'
import type {Timetable} from './service.js'
import type {Route} from '../core/route.js'

/** Where a route out of a terminus is too close to one into it for two trains: metres along each. */
export type Meet=readonly [out:string,into:string,from:number,to:number,theirFrom:number,theirTo:number]
export function checkMeets(data:unknown):asserts data is Meet[] {
  if(!list(data)||!data.every(m=>list(m)&&m.length===6&&typeof m[0]==='string'&&typeof m[1]==='string'&&m.slice(2).every(finite)))
    throw Error('Invalid meeting places of trains')
}

// Time for everyone to get off and for the driver to walk to the other end.
const TURN=120
// A door cycle, for a train that goes straight on.
const DWELL=20
// Half an Sm7, and the time that the switches need after a train.
export const HALF=54
const SWITCHES=10
// A long-distance train of any length has its place this far from the end at the buffers in Helsinki.
// So it stops at the same point as all others, and stays where it is when it turns round.
const HEAD=54
const USUAL=178
/** The most that any train can be on one side of its place. */
export const LONGEST=306

type On=Pick<Route,'far'|'stops'>
type Runs={trip?:{length?:number}}
const outbound=(route:On)=>!route.stops[0].edge
/** How far a train goes ahead of its place on the route, and behind it. half is that of a commuter train. */
export function ahead(route:On,run?:Runs,half=HALF){
  return !route.far?half:outbound(route)?(run?.trip?.length??USUAL)-HEAD:HEAD
}
export function behind(route:On,run?:Runs,half=HALF){
  return !route.far?half:outbound(route)?HEAD:(run?.trip?.length??USUAL)-HEAD
}

type Range=readonly [from:number,to:number]
/** For each route, the others that touch it at switches, and where on both. */
export type Crossings=ReadonlyMap<string,ReadonlyMap<string,readonly (readonly [mine:Range,theirs:Range])[]>>
export function crossingsFrom(meets:readonly Meet[]):Crossings{
  const all=new Map<string,Map<string,[Range,Range][]>>()
  const add=(a:string,b:string,mine:Range,theirs:Range)=>{
    const others=all.get(a)??new Map<string,[Range,Range][]>()
    all.set(a,others)
    others.set(b,[...others.get(b)??[],[mine,theirs]])
  }
  for(const [out,into,a,b,c,d] of meets){
    add(out,into,[a,b],[c,d])
    add(into,out,[c,d],[a,b])
  }
  return all
}
/** Where a train is on its way through switches. before is Infinity once it is past them. */
export function inPlace(route:On,{s,speed=0,run}:{s:number,speed?:number,run?:Runs},[from,to]:Range){
  const v=Math.abs(speed),before=s>to+behind(route,run)?Infinity:from-ahead(route,run)-s
  // A platform beside the switches is out of the way. One that lies on the shared track is not.
  const aside=v<.05&&route.stops.some(stop=>Math.abs(stop.s-s)<3&&(stop.s<from||stop.s>to))
  return {before,inside:before<=0&&!aside,committed:before>0&&v>.05&&before<v*v/1.8+v*1.6+10}
}

function link(table:Timetable,runs:readonly DutyRun[]){
  for(const run of runs){
    if(run.trip.next===undefined)continue
    const next:DutyRun|undefined=table.byId.get(run.trip.next)
    if(!next||next.previousId||next.day!==run.day)throw Error('No run after '+run.uid)
    run.next=next
    run.reverses=!run.trip.through
    run.ends=!!table.routes[next.key].passing
    next.previousId=run.uid
  }
}

/** Leave later, and make up for it at the stops with time to spare. */
function hold(table:Timetable,run:DutyRun,seconds:number){
  if(seconds<=0)return
  const {legs}=table.charts[run.key],end=run.arrive.length-1
  run.start+=seconds
  run.depart[0]+=seconds
  for(let i=1;i<=end;i++){
    const late=run.depart[i-1]+legs[i-1].minimum-run.arrive[i]
    if(late<=0)return
    const wait=Math.min(14,run.depart[i]-run.arrive[i])
    run.arrive[i]+=late
    run.depart[i]=i===end?run.depart[i]+late:Math.max(run.depart[i],run.arrive[i]+wait)
  }
}

/** Seconds until the trains that come in over the same switches are out of the way. */
function wait(table:Timetable,run:DutyRun,meets:readonly Meet[]){
  const first=table.charts[run.key].legs[0],front=ahead(table.routes[run.key],run),rear=behind(table.routes[run.key],run)
  let start=run.start,later=true
  while(later){
    later=false
    for(const [,into,from,to,theirFrom,theirTo] of meets){
      const {legs}=table.charts[into],found=legs.findIndex(leg=>leg.start+leg.length>=(theirFrom+theirTo)/2)
      const end=found<0?legs.length:found+1,last=legs[end-1],duration=run.arrive[1]-run.depart[0]
      const enters=first.timeAt(from-front,duration),leaves=first.timeAt(to+rear,duration)
      for(const other of table.runs[into][run.day]){
        const off=other.depart[end-1],time=other.arrive[end]-off
        // The train itself came in the same way.
        if(other.uid===run.previousId||off>start+leaves||other.arrive[end]<start)continue
        const theirs=table.routes[into],gone=off+last.timeAt(theirTo+behind(theirs,other),time)+SWITCHES
        if(off+last.timeAt(theirFrom-ahead(theirs,other),time)>start+leaves+SWITCHES||gone<=start+enters)continue
        start=gone-enters+.01
        later=true
      }
    }
  }
  return start-run.start
}

/** Join the runs that one train makes, and keep departures clear of arrivals. runs are in order of departure. */
export function settleTrains(table:Timetable,runs:readonly DutyRun[],meets:readonly Meet[]=[]){
  link(table,runs)
  const places=new Map<string,Meet[]>()
  for(const meet of meets)places.set(meet[0],[...places.get(meet[0])??[],meet])
  for(const run of runs){
    const before:DutyRun|undefined=run.previousId===undefined?undefined:table.byId.get(run.previousId)
    if(before){
      const arrival=before.arrive[before.arrive.length-1]
      hold(table,run,arrival+(before.trip.through?DWELL:TURN)-run.start)
      run.arrive[0]=arrival
    }
    const crossed=places.get(run.key)
    if(crossed)hold(table,run,wait(table,run,crossed))
    // One door cycle for both runs.
    if(before)before.depart[before.depart.length-1]=run.start
  }
}
