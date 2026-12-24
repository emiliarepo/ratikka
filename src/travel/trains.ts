// The compiler says which run each train makes next. In between it stands at the platform.
import {finite,list} from '../core/rc.js'
import type {DutyRun} from './duties.js'
import type {Run,RunningChart,Timetable} from './service.js'
import type {Route} from '../core/route.js'
import {ahead,behind,type FarRun} from '../vehicles/long-distance/spec.js'
import {halfTrain,mostUnits,realTrain,stockOf,unitsThatFit} from '../vehicles/commuter/coupling.js'

/** Where two routes are too close for two trains: metres along each. The first is often the way out of a terminus, and the other the way in. */
export type Meet=readonly [out:string,into:string,from:number,to:number,theirFrom:number,theirTo:number]
export function checkMeets(data:unknown):asserts data is Meet[] {
  if(!list(data)||!data.every(m=>list(m)&&m.length===6&&typeof m[0]==='string'&&typeof m[1]==='string'&&m.slice(2).every(finite)))
    throw Error('Invalid meeting places of trains')
}

// Time for everyone to get off and for the driver to walk to the other end.
export const TURN=120
// A door cycle, for a train that goes straight on.
export const DWELL=20
// Half an Sm7, and the time that the switches need after a train.
const HALF=54
const SWITCHES=10
/** The room that a train takes at switches on each side of its middle. A short one takes as much as an Sm7. */
export const roomFor=(half:number)=>Math.max(HALF,half+1)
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
export function inPlace(route:Pick<Route,'far'|'stops'|'line'>,{s,speed=0,run}:{s:number,speed?:number,run?:FarRun},[from,to]:Range){
  const v=Math.abs(speed),half=roomFor(halfTrain(route,run))
  const before=s>to+behind(route,run,half,s)?Infinity:from-ahead(route,run,half,s)-s
  // A platform beside the switches is out of the way. One that lies on the shared track is not.
  const aside=v<.05&&route.stops.some(stop=>Math.abs(stop.s-s)<3&&(stop.s<from||stop.s>to))
  return {before,inside:before<=0&&!aside,committed:before>0&&v>.05&&before<v*v/1.8+v*1.6+10}
}

const central=(route:Route,end:0|-1)=>route.stops.at(end)?.name==='Helsinki'
/** The type of the real train, if this run leaves Helsinki or comes in there. */
function atHelsinki({routes}:Timetable,{key,day,trip:{departures,arrivals}}:DutyRun){
  const route=routes[key],out=central(route,0)
  if(route.far||!out&&!central(route,-1))return
  return realTrain(route.line,out?'out':'in',day,out?departures[0]:arrivals[arrivals.length-1]).stock
}
function link(table:Timetable,runs:readonly DutyRun[]){
  for(const run of runs){
    if(run.trip.next===undefined)continue
    const next:DutyRun|undefined=table.byId.get(run.trip.next)
    if(!next||next.previousId||next.day!==run.day)throw Error('No run after '+run.uid)
    // The Sm2s run in the rush only. They go to the depot instead, and come from there.
    if(atHelsinki(table,run)==='sm2'!==(atHelsinki(table,next)==='sm2'))continue
    run.next=next
    run.reverses=!run.trip.through
    run.ends=!!table.routes[next.key].passing
    next.previousId=run.uid
  }
}

/** Give every train its type and its units. Units join and leave only at Helsinki, and the type never changes on the way. */
function couple(table:Timetable,runs:readonly DutyRun[]){
  for(const first of runs){
    if(first.previousId!==undefined||table.routes[first.key].far)continue
    const chain:DutyRun[]=[]
    for(let run:DutyRun|undefined=first;run;run=run.next)chain.push(run)
    let turned=false
    const turns=chain.map((run,i)=>turned=i>0&&!!chain[i-1].reverses!==turned)
    // Unit 0 stands at the buffers: at the rear on the way out and at the front on the way in.
    const at=chain.findIndex(({key})=>central(table.routes[key],0)||central(table.routes[key],-1))
    if(at<0)continue
    const inbound=!central(table.routes[chain[at].key],0)
    let came:DutyRun|undefined
    for(let from=0,to=0;from<chain.length;from=to){
      do to++
      while(to<chain.length&&!central(table.routes[chain[to-1].key],-1))
      const part=chain.slice(from,to)
      const known=part.find(({key})=>central(table.routes[key],0)||central(table.routes[key],-1))
      if(!known)continue
      const route=table.routes[known.key],out=central(route,0),{departures,arrivals}=known.trip
      let real=realTrain(route.line,out?'out':'in',known.day,out?departures[0]:arrivals[arrivals.length-1])
      // The compiler guesses which train goes out again. Where the real one was of another type, this one stays as it came.
      if(came?.stock&&came.stock!==real.stock)real={stock:stockOf(route,came),units:Math.min(came.units??1,mostUnits(route.line,stockOf(route,came)))}
      came=known
      const units=part.reduce((n,{key})=>unitsThatFit(table.routes[key],n,real.stock),real.units)
      for(const run of part)run.stock=real.stock
      if(units>1)for(const [i,run] of part.entries()){
        run.units=units
        run.mirrored=(turns[from+i]!==turns[at])!==inbound
      }
    }
  }
}

/** Leave later, and make up for it at the stops with time to spare. */
export function hold({legs}:Pick<RunningChart,'legs'>,run:Pick<Run,'start'|'arrive'|'depart'>,seconds:number){
  if(seconds<=0)return
  const end=run.arrive.length-1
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
  const own=table.routes[run.key],first=table.charts[run.key].legs[0],half=roomFor(halfTrain(own,run))
  let start=run.start,later=true
  while(later){
    later=false
    for(const [,into,from,to,theirFrom,theirTo] of meets){
      const {legs}=table.charts[into],found=legs.findIndex(leg=>leg.start+leg.length>=(theirFrom+theirTo)/2)
      const end=found<0?legs.length:found+1,last=legs[end-1]
      // It makes up time on the first leg, so it comes to the switches sooner after a later start.
      const duration=Math.max(first.minimum,run.arrive[1]-start)
      const enters=first.timeAt(from-ahead(own,run,half,from),duration),leaves=first.timeAt(to+behind(own,run,half,to),duration)
      const others:readonly DutyRun[]=table.runs[into][run.day]
      for(const other of others){
        const off=other.depart[end-1],time=other.arrive[end]-off
        // The train itself came in the same way.
        if(other.uid===run.previousId||off>start+leaves||other.arrive[end]<start)continue
        const theirs=table.routes[into],room=roomFor(halfTrain(theirs,other)),gone=off+last.timeAt(theirTo+behind(theirs,other,room,theirTo),time)+SWITCHES
        if(off+last.timeAt(theirFrom-ahead(theirs,other,room,theirFrom),time)>start+leaves+SWITCHES||gone<=start+enters)continue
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
  couple(table,runs)
  const places=new Map<string,Meet[]>()
  for(const meet of meets)places.set(meet[0],[...places.get(meet[0])??[],meet])
  for(const run of runs){
    const before:DutyRun|undefined=run.previousId===undefined?undefined:table.byId.get(run.previousId)
    if(before){
      const arrival=before.arrive[before.arrive.length-1]
      hold(table.charts[run.key],run,arrival+(before.trip.through?DWELL:TURN)-run.start)
      run.arrive[0]=arrival
    }
    const crossed=places.get(run.key)
    if(crossed)hold(table.charts[run.key],run,wait(table,run,crossed))
    // One door cycle for both runs.
    if(before)before.depart[before.depart.length-1]=run.start
  }
}
