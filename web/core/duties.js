// Service trips and physical cars have separate identities. GTFS supplies no
// blocks for this feed. All links below are local simulation decisions.
import {Route,angle,mix,smooth} from './route.js'
import {Timetable} from './service.js'

export const line12Turns={
  '12-0':{to:'12-1',reverse:true},
  '12-1':{to:'12-0',reverse:false}
}

// Construct driving paths separately from the immutable rails and islands.
// The incoming path borrows the outgoing path for a complete half-car on
// either side of the stop, so every seat stays put when the run changes.
function approach(incoming,outgoing,reverse,crossover){
  const sign=reverse?-1:1
  const exit=outgoing.first
  const start=incoming.last-90
  const knots=[]
  function append(p){
    const prev=knots.at(-1)
    const s=prev?prev.s+Math.hypot(p.x-prev.x,p.z-prev.z):start
    knots.push({x:p.x,y:p.y,z:p.z,s})
  }
  if(reverse){
    const [x,,z]=crossover[0]
    const entry=incoming.nearest(x,z,start,incoming.last)
    for(let d=start;d<entry.s-.25;d++)append(incoming.pose(d))
    for(const [x,y,z] of crossover)append({x,y,z})
    const [ex,,ez]=crossover.at(-1)
    const link=outgoing.nearest(ex,ez,0,exit+90)
    if(entry.distance>.02||link.distance>.02)throw Error('Detached crossover to '+outgoing.key)
    append(outgoing.pose(exit+22))
  }else{
    for(let d=start;d<incoming.last-28;d++)append(incoming.pose(d))
    append(outgoing.pose(exit-24))
  }
  const last=knots.at(-1).s+(reverse?22:24)
  function point(s){
    if(s<start)return incoming.pose(s)
    if(s>=knots.at(-1).s)return outgoing.pose(exit+sign*(s-last))
    const i=knots.findIndex(p=>p.s>s)
    const a=knots[i-1],b=knots[i],f=(s-a.s)/(b.s-a.s)
    return {x:mix(a.x,b.x,f),y:mix(a.y,b.y,f),z:mix(a.z,b.z,f)}
  }
  const step=incoming.step
  const n=Math.ceil((last+Math.min(35,reverse?exit:outgoing.length-exit))/step)
  const points=incoming.points.slice(0,Math.ceil(start/step))
  const speed=Array.from(incoming.speed).slice(0,points.length)
  for(let i=points.length;i<=n;i++){
    const p=point(i*step)
    points.push([p.x,p.y,p.z])
    const limit=incoming.pose(i*step).limit
    speed.push(reverse?Math.min(limit,18):limit)
  }
  const stops=incoming.stops.slice()
  stops[stops.length-1]={...outgoing.stops[0],s:last,side:sign*outgoing.stops[0].side}
  const route=new Route(incoming.key,{...incoming,points,length:n*step,last,stops,speed})
  route.bridgeRanges=incoming.bridgeRanges
  const pose=route.pose.bind(route)
  route.pose=(s,lateral=0)=>{
    const d=s-last
    if(d<=-26)return pose(s,lateral)
    const p=outgoing.pose(exit+sign*d,sign*lateral)
    if(reverse){
      p.tx*=-1;p.tz*=-1;p.bearing+=Math.PI;p.grade*=-1;p.curvature*=-1
    }
    if(d>=-23.6)return p
    // Ease out the last fraction of a sample and match the stock rail tangent.
    const q=pose(s,lateral),f=smooth((d+26)/2.4)
    const bearing=q.bearing+angle(q.bearing,p.bearing)*f
    return {...q,x:mix(q.x,p.x,f),y:mix(q.y,p.y,f),z:mix(q.z,p.z,f),
      bearing,tx:Math.sin(bearing),tz:-Math.cos(bearing),grade:mix(q.grade,p.grade,f),
      curvature:mix(q.curvature,p.curvature,f)}
  }
  return route
}

// Solve the chords from the same physical end on both services. Simply
// reversing an already solved array loses the chord corrections on curves.
export function bodySections(route,s,lengths,flip){
  if(!flip)return route.sections(s,lengths)
  return Route.prototype.sections.call({pose:d=>route.pose(s-d)},0,lengths)
}

export function dutyRoutes(routes,turns){
  const berths={...routes}
  for(const [key,route] of Object.entries(routes)){
    const turn=turns?.[key]
    if(!routes[turn?.to])throw Error('Missing turn for '+key)
    if(turn.connector)berths[key]=Object.assign(Object.create(Route.prototype),route,{serviceCount:route.stops.length-1})
    if(!turn.reverse)continue
    if(!turn.via?.length)throw Error('Missing crossover for '+key+'. Recompile paths.rc.')
    const raw=routes[turn.to],[x,,z]=turn.via.at(-1)
    const join=raw.nearest(x,z,0,raw.first+90)
    // Allow half a car, stopping tolerance and a metre past the switch.
    const first=Math.min(raw.first,join.s-17-6.5-1)
    if(first<24)throw Error('No safe turnback berth at '+turn.to)
    const stops=raw.stops.slice()
    stops[0]={...stops[0],s:first}
    berths[turn.to]=Object.assign(Object.create(Route.prototype),raw,{stops,first})
  }
  const result={}
  for(const [key,incoming] of Object.entries(berths)){
    const {to,reverse,via}=turns[key]
    if(!reverse&&incoming.stops.at(-1).code!==berths[to].stops[0].code)
      throw Error('Missing physical loop from '+key+' to '+to)
    result[key]=approach(incoming,berths[to],reverse,via)
    result[key].turn=turns[key]
  }
  return result
}

// Each terminal has one usable departure berth. Pair in chronological order.
// A slightly late arrival can delay its departure. Do not steal a departure
// needed by a later, closer arrival when two trips enter and only one leaves.
function pair(arrivals,departures,reverse){
  let j=0
  for(const [i,run] of arrivals.entries()){
    const end=run.arrive.at(-1)
    while(departures[j]&&(departures[j].start<end-65||departures[j].start<=run.start))j++
    run.priorDeparture=departures[j-1]?.uid
    const next=departures[j]
    if(!next||next.start>end+1800||arrivals[i+1]?.arrive.at(-1)<next.start-65)continue
    run.next=next
    run.reverses=reverse
    next.previousId=run.uid
    j++
  }
}

function delay(run,seconds){
  if(seconds<=0)return
  run.start+=seconds
  for(let i=0;i<run.arrive.length;i++){
    run.arrive[i]+=seconds
    run.depart[i]+=seconds
  }
}

// Reserve a shared berth once per visit. A paired arrival and departure
// occupy one slot. Absorb long layovers on the approach, including the Nihti
// loop. Keep the public schedule immutable when a following car has to wait.
function reservePlatforms(table,runs,shared){
  const events=[],clear=new Map(),queue=new Map(),approach=new Map()
  // Only release a visit once its incoming departure is final, including
  // the first leg after a paired terminal visit.
  function enqueue(run,i){
    const code=table.routes[run.key].stops[i].code
    const next=i===run.arrive.length-1?run.next:null
    let at=run.arrive[i]
    if(i)at=Math.max(at,run.depart[i-1]+table.charts[run.key].legs[i-1].minimum)
    if(next&&shared.has(code))at=Math.max(at,next.start-40)
    // Cars enter each loop in departure order from its single upstream berth.
    if(i===run.arrive.length-1&&shared.has(code)){
      at=Math.max(at,(approach.get(code)??0)+1)
      approach.set(code,at)
    }
    events.push({run,i,at,code,next})
  }
  for(const run of runs)if(!run.previousId)enqueue(run,0)
  while(events.length){
    events.sort((a,b)=>b.at-a.at||b.run.uid.localeCompare(a.run.uid))
    const {run,i,at,code,next}=events.pop()
    let arrival=Math.max(at,clear.get(code)??0)
    if(i===run.arrive.length-1&&shared.has(code))arrival=table.charts[run.key].layover(run,arrival,queue)
    run.arrive[i]=arrival
    if(next){
      next.arrive[0]=arrival
      next.start=next.depart[0]=run.depart[i]=Math.max(next.start,arrival+25)
    }else{
      const dwell=i===0?25:i===run.arrive.length-1?38:14
      run.depart[i]=Math.max(run.depart[i],arrival+dwell)
      if(!i)run.start=run.depart[0]
    }
    if(shared.has(code))clear.set(code,run.depart[i]+22)
    if(next)enqueue(next,1)
    else if(i+1<run.arrive.length)enqueue(run,i+1)
  }
}

export class DutyTable extends Timetable{
  constructor(routes,source,turns){
    super(routes,source)
    turns??=Object.fromEntries(Object.entries(routes).map(([key,r])=>[key,r.turn??line12Turns[key]]).filter(([,turn])=>turn))
    this.turns=turns
    const lines=new Map(),shared=new Set()
    for(const route of Object.values(routes))for(const {code} of route.stops){
      if(!code)continue
      if(lines.has(code)&&lines.get(code)!==route.line)shared.add(code)
      lines.set(code,route.line)
    }
    for(let day=0;day<7;day++){
      const runs=Object.values(this.runs).flatMap(week=>week[day]).sort((a,b)=>a.start-b.start||a.uid.localeCompare(b.uid))
      const inbound=new Set()
      for(const [from,{to,reverse}] of Object.entries(turns)){
        if(!this.runs[from]||!this.runs[to])continue
        if(inbound.has(to))throw Error('Ambiguous turn into '+to)
        inbound.add(to)
        pair(this.runs[from][day],this.runs[to][day],reverse)
      }
      let number=638
      for(const first of runs){
        if(first.previousId)continue
        let flip=false
        for(let run=first;run;run=run.next){
          run.vehicle=first.uid
          run.number=number
          run.flip=flip
          if(run.reverses)flip=!flip
        }
        number++
      }
      // Propagate actual times forward. Extend the last leg where the berth
      // is occupied, never freeze a moving tram or board through a closed door.
      for(const run of runs){
        const to=turns[run.key]?.to
        if(!this.runs[to])continue
        const before=this.byId.get(run.priorDeparture)
        const last=run.arrive.length-1
        if(before)run.arrive[last]=Math.max(run.arrive[last],before.start+55)
        const arrival=run.arrive[last]
        if(run.next){
          delay(run.next,arrival+25-run.next.start)
          // Both charts share one door cycle. Only the outbound chart owns
          // this car from the instant it reaches the platform.
          run.next.arrive[0]=arrival
          run.depart[last]=run.next.start
        }else run.depart[last]=arrival+38
      }
      if(shared.size)reservePlatforms(this,runs,shared)
    }
  }

  current(run,local){
    while(run.next&&local>=run.arrive.at(-1))run=run.next
    return run
  }

  at(time){
    const entries=super.at(time)
    const active=[]
    for(const e of entries){
      if(e.run.next&&time-e.offset>=e.run.arrive.at(-1))continue
      e.uid=e.run.vehicle
      e.number=e.run.number
      e.flip=e.run.flip
      active.push(e)
    }
    return active
  }

  ride(...args){
    const e=super.ride(...args)
    return {...e,uid:e.run.vehicle,number:e.run.number,flip:e.run.flip}
  }
}
