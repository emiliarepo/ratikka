import {alignment} from './bore/alignment.js'
import type {MetroData,MetroDirection,MetroTrip} from './data.js'
import {M300_LENGTH} from './m300/index.js'

export const week=604800
export const dwell=12
export const doorSeconds=1.35
const acceleration=1.2

// Fit a symmetric acceleration, cruise and braking profile to a published interval.
export function flight(length:number,seconds:number,limit:number){
  const disc=seconds*seconds-4*length/acceleration
  const peak=2*length/(seconds+Math.sqrt(disc))
  if(!(disc>=0&&length>0&&seconds>0&&peak<=limit))throw Error('Insufficient running time for metro segment')
  const ramp=peak/acceleration
  return (time:number)=>{
    if(time<=0)return {s:0,speed:0}
    if(time>=seconds)return {s:length,speed:0}
    if(time<ramp)return {s:.5*acceleration*time*time,speed:acceleration*time}
    const left=seconds-time
    if(left<ramp)return {s:length-.5*acceleration*left*left,speed:acceleration*left}
    return {s:peak*(time-.5*ramp),speed:peak}
  }
}

function tail(length:number,limit:number){
  const top=Math.min(limit,14),ramp=top/acceleration
  return {
    seconds:length/top+.5*ramp,
    at(t:number){
      return t<ramp?{s:.5*acceleration*t*t,speed:acceleration*t}:{s:top*(t-.5*ramp),speed:top}
    }
  }
}

export interface MetroRun {
  id:string
  trip:MetroTrip
  calls:{arrive:number;depart:number}[]
  start:number
  end:number
  legs:ReturnType<typeof flight>[]
}
export interface MetroFrame {
  run:MetroRun
  offset:number
  s:number
  speed:number
  doors:number
  stop?:number
  next:number
}

// Alighting transfers the cab to the timetable at this platform. An early
// train stays here. Only this train gets any extra time needed to board.
export type MetroHandover={index:number;offset:number;extra:number}
export type Handovers=ReadonlyMap<MetroRun,MetroHandover>
export function extraDwell(run:MetroRun,offset:number,index:number,handoffs?:Handovers){
  const h=handoffs?.get(run)
  return h&&h.offset===offset&&index>=h.index?h.extra:0
}

export function doorsAt(seconds:number){
  return Math.max(0,Math.min(1,(seconds-.45)/doorSeconds,(dwell-seconds-.35)/doorSeconds))
}

function line(data:MetroData,d:MetroDirection){
  const {stops,id}=d,stations=id===0?data.stations:[...data.stations].reverse()
  const track=alignment(d,stations)
  const length=track.end,last=stops.length-1
  function pose(s:number){
    const p=track.pose(s),a=track.pose(s-1),b=track.pose(s+1)
    const dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz)
    return {...p,tx:dx/n,tz:dz/n}
  }
  function limit(s:number){
    let value=d.limits[0][1]
    for(const [at,n] of d.limits){
      if(at>s)break
      value=n
    }
    return value/3.6
  }
  const approach=tail(stops[0].s-M300_LENGTH/2,limit(0))
  const exit=tail(length-stops[last].s-M300_LENGTH/2,limit(length))
  const spans=stops.slice(1).map((stop,i)=>{
    const start=stops[i].s,metres=stop.s-start
    let bound=limit(start)
    for(const [s,n] of d.limits)if(s>start&&s<stop.s)bound=Math.min(bound,n/3.6)
    const top=Math.min(bound,Math.sqrt(acceleration*metres))
    return {metres,bound,minimum:Math.ceil(metres/top+top/acceleration)}
  })
  const legs=new Map<string,ReturnType<typeof flight>>()
  const epoch=Date.parse(data.week)
  const preceding=stops.map(()=>-Infinity)
  const runs:MetroRun[]=d.trips.map(trip=>{
    const day=(Date.parse(trip.date)-epoch)/1000
    // The feed rounds times to minutes. Work out from the middle station
    // so a short outer interval does not move the central connections.
    const departures=trip.departures.map(t=>t+day)
    const middle=Math.floor(last/2)
    for(let i=middle;i<last;i++)
      departures[i+1]=Math.max(departures[i+1],departures[i]+spans[i].minimum+dwell)
    for(let i=middle-1;i>=0;i--)
      departures[i]=Math.min(departures[i],departures[i+1]-spans[i].minimum-dwell)
    const calls=departures.map((depart,i)=>{
      if(depart-preceding[i]<90)throw Error('Insufficient separation after fitting metro service')
      preceding[i]=depart
      return {arrive:depart-dwell,depart}
    })
    return {trip,id:trip.date+'/'+trip.id,calls,start:calls[0].arrive-approach.seconds,
      end:calls[last].depart+exit.seconds,
      legs:calls.slice(1).map((call,i)=>{
        const seconds=call.arrive-calls[i].depart,key=i+'/'+seconds
        const current=legs.get(key)
        if(current)return current
        const {metres,bound}=spans[i]
        const leg=flight(metres,seconds,bound)
        legs.set(key,leg)
        return leg
      })}
  })

  function next(index:number,clock:number,handoffs?:Handovers){
    const cycle=Math.floor(clock/week)*week,time=clock-cycle
    let low=0,high=runs.length
    while(low<high){
      const i=(low+high)>>1
      const run=runs[i]
      if(run.calls[index].depart+extraDwell(run,cycle,index,handoffs)<time)low=i+1
      else high=i
    }
    const offset=cycle+(low===runs.length?week:0),run=runs[low]??runs[0]
    return {run,id:run.id,trip:run.trip,depart:run.calls[index].depart+offset+extraDwell(run,offset,index,handoffs),offset}
  }

  function sample(run:MetroRun,clock:number,offset:number,handoffs?:Handovers):MetroFrame{
    const h=handoffs?.get(run)
    const t=h?.offset===offset?Math.max(clock-offset-h.extra,run.calls[h.index].depart-dwell/2):clock-offset
    let i=0
    while(i<=last&&t>run.calls[i].depart)i++
    if(i>last){
      const p=exit.at(t-run.calls[last].depart)
      return {run,offset,s:stops[last].s+p.s,speed:p.speed,doors:0,next:stops.length}
    }
    const {arrive,depart}=run.calls[i]
    if(t>=arrive)return {run,offset,s:stops[i].s,speed:0,doors:doorsAt(depart-t),stop:i,next:i}
    if(!i){
      const p=approach.at(arrive-t)
      return {run,offset,s:stops[0].s-p.s,speed:p.speed,doors:0,next:0}
    }
    const p=run.legs[i-1](t-run.calls[i-1].depart)
    return {run,offset,s:stops[i-1].s+p.s,speed:p.speed,doors:0,next:i}
  }

  function at(clock:number,handoffs?:Handovers){
    const rows:MetroFrame[]=[]
    const cycle=Math.floor(clock/week)*week
    for(const offset of [cycle-week,cycle,cycle+week]){
      const t=clock-offset
      const end=(run:MetroRun)=>run.end+extraDwell(run,offset,last,handoffs)
      if(t<runs[0].start||t>end(runs[runs.length-1]))continue
      let low=0,high=runs.length
      while(low<high){
        const i=(low+high)>>1
        if(end(runs[i])<t)low=i+1
        else high=i
      }
      for(let i=low;i<runs.length&&runs[i].start<=t;i++)rows.push(sample(runs[i],clock,offset,handoffs))
    }
    return rows
  }
  return {id,stops,stations,length,pose,limit,runs,next,sample,at}
}
export type MetroRoute=ReturnType<typeof line>
export function metroService(data:MetroData){
  return {stations:data.stations,routes:data.directions.map(d=>line(data,d))}
}
export type MetroService=ReturnType<typeof metroService>
