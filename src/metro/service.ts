import {hakaniemiPlatformData} from './east/hakaniemi-access.js'
import {terminalLead} from './east/terminal-tail.js'
import {tapiolaService} from './tapiola-service.js'
import type {M300Pose} from './m300/index.js'
import {alignment} from './bore/alignment.js'
import {platformFor} from './stations/frame.js'
import type {MetroData,MetroDirection,MetroTrip} from './data.js'
import {lineStock,stockGeometry,type MetroStock} from './stock.js'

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
  stock:MetroStock
  order:number
  id:string
  trip:MetroTrip
  first:number
  last:number
  stopCount:number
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
  path?:{pose(s:number):M300Pose}
  fitTail?:true
}

// Calls and legs are trip-local. Frames and saved holds use route indices.
export const callAt=(run:MetroRun,index:number)=>run.calls[index-run.first]

export const dropOffOnly=(run:MetroRun,index:number|undefined)=>
  run.trip.tapiolaCall==='drop-off only'&&index===run.last

export function outOfService(frame:MetroFrame){
  return !!frame.path&&!frame.fitTail
}

// The first slot is the route entrance. Remaining slots are departures.
// A hold extends a platform visit, leaving all completed movements alone.
export interface Adjustment {
  offset:number
  shifts:number[]
  arrived?:number
  parked?:number
}
// A manual stop may be short or long of the target. Reuse the scheduled
// acceleration profile, stretching time too for a longer run so neither
// speed nor acceleration increases. The next platform is back on its mark.
export function handoverLeg(run:MetroRun,stops:MetroDirection['stops'],i:number,parked:number){
  const length=stops[i+1].s-stops[i].s
  const ratio=(stops[i+1].s-parked)/length
  const stretch=Math.max(1,ratio)
  const seconds=callAt(run,i+1).arrive-callAt(run,i).depart
  return {parked,ratio,stretch,extra:seconds*(stretch-1)}
}
export type Adjustments=ReadonlyMap<MetroRun,Adjustment>
export function shift(run:MetroRun,offset:number,index:number,changes?:Adjustments){
  const row=changes?.get(run)
  return row?.offset===offset?row.shifts[index+1]:0
}

export function doorsAt(seconds:number,elapsed=dwell-seconds){
  return Math.max(0,Math.min(1,(seconds-.45)/doorSeconds,(elapsed-.35)/doorSeconds))
}

function line(data:MetroData,d:MetroDirection,mixed:boolean){
  const longest=stockGeometry(mixed?'M200':'M300').length
  const {stops,id}=d
  const stations=stops.map(stop=>platformFor(data.stations.find(s=>s.id===stop.station)!,id))
  const track=alignment(d,stations)
  const length=track.end,last=stops.length-1
  const pose=track.railPose
  function limit(s:number){
    let value=d.limits[0][1]
    for(const [at,n] of d.limits){
      if(at>s)break
      value=n
    }
    return value/3.6
  }
  // Brake to the exact start of each lower limit. Sampling ahead in
  // whole metres can put the first frame across a portal over its limit.
  function speedCeiling(s:number){
    let speed=limit(s)
    for(const [at,n] of d.limits){
      if(at<=s||n/3.6>=speed)continue
      speed=Math.min(speed,Math.sqrt((n/3.6)**2+2*(at-s)))
    }
    return speed
  }
  const entryLength=stops[0].s-longest/2
  const approach=tail(entryLength,limit(0))
  const restartSeconds=Math.ceil(approach.seconds+Math.min(limit(0),14)/(2*acceleration))
  const restart=flight(entryLength,restartSeconds,Math.min(limit(0),14))
  const restartExtra=restartSeconds-approach.seconds
  const exit=tail(length-stops[last].s-longest/2,limit(length))
  function branch(key:'M1'|'M2'){
    if(!d.eastLeadouts)return
    const lead=terminalLead(d.eastLeadouts[key],id,pose)
    const stop=stops[id===0?last:0].s
    if(Math.abs(lead.phase-stop)<120||Math.abs(lead.phase-stop)>390)throw Error('Invalid private through-tunnel phase')
    const motion=tail(Math.abs(lead.phase-stop),14)
    return {lead,motion}
  }
  const fitted={M1:branch('M1'),M2:branch('M2')}
  const spans=stops.slice(1).map((stop,i)=>{
    const start=stops[i].s,metres=stop.s-start
    let bound=limit(start)
    for(const [s,n] of d.limits)if(s>start&&s<stop.s)bound=Math.min(bound,n/3.6)
    const top=Math.min(bound,Math.sqrt(acceleration*metres))
    return {metres,bound,minimum:Math.ceil(metres/top+top/acceleration)}
  })
  const legs=new Map<string,ReturnType<typeof flight>>()
  const epoch=Date.parse(data.week)
  // Keep Rautatientori fixed when stations are added to either end.
  const centre=stations.findIndex(s=>s.id==='1000103')
  const anchor=centre<0?Math.floor(last/2):centre
  const tapiola=stops.findIndex(s=>s.station==='2000103')
  const preceding=stops.map(()=>-Infinity)
  const assigned={M1:0,M2:0}
  const runs:MetroRun[]=d.trips.map((trip,order)=>{
    const day=(Date.parse(trip.date)-epoch)/1000
    // The feed rounds times to minutes. Work out from Rautatientori
    // so a short outer interval does not move the central connections.
    const first=trip.tapiolaCall==='pick-up only'?tapiola:0
    const final=trip.tapiolaCall==='drop-off only'?tapiola:last
    if(first<0||final<first||trip.departures.length!==final-first+1)throw Error('Invalid metro trip span')
    const departures=trip.departures.map(t=>t+day)
    for(let i=anchor-first;i<final-first;i++)
      departures[i+1]=Math.max(departures[i+1],departures[i]+spans[first+i].minimum+dwell)
    for(let i=anchor-first-1;i>=0;i--)
      departures[i]=Math.min(departures[i],departures[i+1]-spans[first+i].minimum-dwell)
    const calls=departures.map((depart,i)=>{
      if(depart-preceding[first+i]<90)throw Error('Insufficient separation after fitting metro service')
      preceding[first+i]=depart
      return {arrive:depart-dwell,depart}
    })
    const rotation=lineStock[trip.line]
    const stock=mixed?rotation[(trip.trunkOrder??assigned[trip.line]++)%rotation.length]:'M300'
    return {order,first,last:final,stopCount:stops.length,trip,stock,id:trip.date+'/'+trip.id,calls,
      start:calls[0].arrive-(trip.tapiolaCall==='pick-up only'?0:
        id===1?fitted[trip.line]?.motion.seconds??approach.seconds:approach.seconds),
      end:calls.at(-1)!.depart+(trip.tapiolaCall==='drop-off only'?0:
        id===0?fitted[trip.line]?.motion.seconds??exit.seconds:exit.seconds),
      legs:calls.slice(1).map((call,i)=>{
        const seconds=call.arrive-calls[i].depart,key=(first+i)+'/'+seconds
        const current=legs.get(key)
        if(current)return current
        const {metres,bound}=spans[first+i]
        const leg=flight(metres,seconds,bound)
        legs.set(key,leg)
        return leg
      })}
  })

  // A later train leaving Matinkylä can start before a Tapiola pick-up.
  // Search active trains separately for each pair of endpoints.
  const through=runs.filter(r=>r.first===0&&r.last===last)
  const groups=through.length===runs.length?[runs]:[through,runs.filter(r=>r.first!==0||r.last!==last)]
  if(d.eastLeadouts){
    for(const group of groups)for(const [i,run] of group.entries()){
      const after=group[(i+1)%group.length],next=i+1===group.length?week:0
      if(after.start+next<=run.start||after.end+next<=run.end)throw Error('Fitted Metro endpoint duty order')
    }
  }
  for(let i=0;i<stops.length;i++){
    const first=runs.find(r=>r.first<=i&&i<=r.last)
    if(!first||callAt(first,i).depart+week-preceding[i]<90)throw Error('Insufficient separation at the metro week boundary')
  }

  function next(index:number,clock:number,changes?:Adjustments,service?:MetroRun['trip']['line']){
    const candidates=groups.length===1||(id===0?index>=tapiola:index<tapiola)?runs:through
    // A Sunday service may still be calling after Monday midnight.
    const final=candidates[candidates.length-1]
    let cycle=Math.ceil((clock-callAt(final,index).depart)/week)*week
    if(callAt(final,index).depart+cycle-week+shift(final,cycle-week,index,changes)>=clock)cycle-=week
    const time=clock-cycle
    let low=0,high=candidates.length
    while(low<high){
      const i=(low+high)>>1
      const run=candidates[i]
      if(callAt(run,index).depart+shift(run,cycle,index,changes)<time)low=i+1
      else high=i
    }
    if(service){
      const end=low+candidates.length
      while(low<end&&candidates[low%candidates.length].trip.line!==service)low++
      if(low===end)throw Error('Missing metro service '+service)
    }
    const offset=cycle+(low>=candidates.length?week:0),run=candidates[low%candidates.length]
    return {run,id:run.id,trip:run.trip,depart:callAt(run,index).depart+offset+shift(run,offset,index,changes),offset}
  }

  function sample(run:MetroRun,clock:number,offset:number,changes?:Adjustments):MetroFrame{
    const t=clock-offset
    const row=changes?.get(run)
    const timing=row?.offset===offset?row:undefined
    const {first,last}=run
    let i=timing?.arrived??first
    while(i<=last&&t>callAt(run,i).depart+(timing?.shifts[i+1]??0))i++
    if(i>last){
      const branch=id===0?fitted[run.trip.line]:undefined
      const elapsed=t-callAt(run,last).depart-(timing?.shifts[i]??0)
      if(branch){
        const p=branch.motion.at(Math.min(branch.motion.seconds,Math.max(0,elapsed)))
        return {run,offset,s:Math.min(branch.lead.phase,stops[last].s+p.s),speed:p.speed,doors:0,
          next:stops.length,path:branch.lead,fitTail:true}
      }
      const p=exit.at(elapsed)
      return {run,offset,s:stops[last].s+p.s,speed:p.speed,doors:0,next:stops.length}
    }
    const here=t-(timing?.shifts[i]??0)
    const correction=timing?.arrived===i-1&&timing.parked!==undefined
      ?handoverLeg(run,stops,i-1,timing.parked):undefined
    const {depart}=callAt(run,i),arrive=callAt(run,i).arrive+(correction?.extra??0)
    if(here>=arrive||i===timing?.arrived){
      const left=depart+(timing?.shifts[i+1]??0)-t
      const elapsed=i===timing?.arrived?dwell/2:here-arrive
      const s=i===timing?.arrived?timing.parked??stops[i].s:stops[i].s
      return {run,offset,s,speed:0,doors:doorsAt(left,elapsed),stop:i,next:i}
    }
    if(i===first){
      const branch=id===1?fitted[run.trip.line]:undefined
      if(branch){
        // No synthetic stop, restart, or player-selectable position in
        // the sealed tunnel. A scheduled hold waits at its hidden limit.
        const p=branch.motion.at(Math.min(branch.motion.seconds,Math.max(0,arrive-here)))
        return {run,offset,s:Math.max(branch.lead.phase,stops[0].s-p.s),speed:p.speed,doors:0,
          next:0,path:branch.lead,fitTail:true}
      }
      if(timing?.shifts[0]){
        const p=restart(here-run.start+restartExtra)
        return {run,offset,s:longest/2+p.s,speed:p.speed,doors:0,next:0}
      }
      const p=approach.at(arrive-here)
      return {run,offset,s:stops[0].s-p.s,speed:p.speed,doors:0,next:0}
    }
    const elapsed=here-callAt(run,i-1).depart
    if(correction){
      const {parked,ratio,stretch}=correction,p=run.legs[i-first-1](elapsed/stretch)
      return {run,offset,s:parked+p.s*ratio,speed:p.speed*ratio/stretch,doors:0,next:i}
    }
    const p=run.legs[i-first-1](elapsed)
    return {run,offset,s:stops[i-1].s+p.s,speed:p.speed,doors:0,next:i}
  }

  function at(clock:number,changes?:Adjustments){
    const rows:MetroFrame[]=[]
    const cycle=Math.floor(clock/week)*week
    for(const offset of [cycle-week,cycle,cycle+week])for(const runs of groups){
      const t=clock-offset
      const end=(run:MetroRun)=>run.end+shift(run,offset,run.last,changes)
      if(t<runs[0].start||t>end(runs[runs.length-1]))continue
      let low=0,high=runs.length
      while(low<high){
        const i=(low+high)>>1
        if(end(runs[i])<t)low=i+1
        else high=i
      }
      for(let i=low;i<runs.length&&runs[i].start<=t;i++){
        const run=runs[i]
        // A temporary live hold cannot create a row already moving out of
        // a partly visible entrance. The fitted east lead starts hidden;
        // keep the queued service off the rendered path until it is due.
        if((fitted.M1&&id===1||run.trip.tapiolaCall==='pick-up only')&&t<run.start+shift(run,offset,-1,changes))break
        if(t<run.start+shift(run,offset,-1,changes)-restartExtra){
          // Only the first waiting service can be inside the mouth.
          if(rows.length&&rows[rows.length-1].s<1.5*longest+3)break
          rows.push(sample(run,clock,offset,changes))
          break
        }
        rows.push(sample(run,clock,offset,changes))
      }
    }
    if(groups.length>1)rows.sort((a,b)=>b.s-a.s)
    return rows
  }
  return {id,direction:d,stops,stations,tapiola,length,pose,limit,speedCeiling,runs,next,sample,at,restartExtra}
}
export type MetroRoute=ReturnType<typeof line>
export function metroService(data:MetroData){return service(data,false)}
export function metroEastCabPractice(data:MetroData){return service(data,true)}
function service(data:MetroData,eastCabPractice:boolean){
  const serviceDate=data.week
  data=hakaniemiPlatformData(data)
  if(eastCabPractice&&((!data.eastProvenance&&!data.releaseWorld)||data.stations.length!==16||data.directions.some(d=>!d.eastLeadouts)))
    throw Error('Eastern cab practice needs the qualified through tracks')
  const mixed=!!data.releaseWorld&&!eastCabPractice&&!data.tapiolaCabPractice
  const routes=data.directions.map(d=>line(data,d,mixed))
  const vuosaari=data.vuosaariDirections?.map(d=>line(data,d,mixed))
  const corridors=vuosaari?[routes,vuosaari]:[routes]
  // The trip order on the shared tracks is independent of branch chainage.
  const trunk=vuosaari?routes.map(route=>{
    const i=route.stops.findIndex(s=>s.station==='1000111')
    const runs=route.runs.concat(vuosaari[route.id].runs).sort((a,b)=>callAt(a,i).depart-callAt(b,i).depart)
    return {...route,runs}
  }):routes
  const junction=new Map<MetroRun,{previous:MetroRun;next:MetroRun;route:MetroRoute}>()
  if(vuosaari)for(const {id,runs} of trunk)for(const [i,run] of runs.entries()){
    const route=routes[id].runs[run.order]===run?routes[id]:vuosaari[id]
    junction.set(run,{previous:runs.at(i-1)!,next:runs[(i+1)%runs.length],route})
  }
  const tapiolaCabPractice=data.tapiolaCabPractice===true
  const forLine=(line?:MetroTrip['line'])=>line==='M1'&&vuosaari?vuosaari:routes
  return {stations:data.stations,routes,corridors,forLine,junction,easternBranch:data.easternBranch,tapiolaCabPractice,eastCabPractice,serviceDate,
    throughService:!!data.releaseWorld&&!eastCabPractice,
    tapiola:!eastCabPractice&&!tapiolaCabPractice&&data.tapiolaPocket?tapiolaService(data.tapiolaPocket,trunk,flight,week):undefined}
}
export type MetroService=ReturnType<typeof metroService>
