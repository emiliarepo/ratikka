import type {Entrance,Station} from '../../parts/platforms/frame.js'
import {furnishTicketHall} from '../../parts/passage/hall.js'
import {escalatorSpeed} from '../../parts/escalator/index.js'

type XY = readonly [x:number,z:number]
interface DoorPose {x:number;y:number;z:number;bearing:number}

// Projected game coordinates. Each corner is the intersection of two approach
// tangents, not a waypoint on the walking line. See docs/metro-stations-central.md.
interface Approach {
  lead:number
  corners:XY[]
  stairs?:{leg:number; run:number; top?:number; fromEnd?:number; level:number}[]
  run:number
  hall:number
  width:number
  bankLeg?:number
  rampLeg?:number
  join?:{from:XY;fraction:number}
}
const plans:Record<string,Approach>={
  // Health centre and opposite Kamppi Centre ends, not a shared lobby.
  n14258325022:{lead:7.6,corners:[[-888,156]],run:56.8,hall:9.5,width:5.2},
  n256267084:{lead:30,corners:[[-692,22]],run:45,hall:9.75,width:7.32},
  // Asematunneli -> Kompassitaso -> shared westbound bank.
  n189437356:{lead:16/Math.cos(.064),corners:[[-289.2,-77],[-289.2,-66.55],[-349.3,-66.55],[-349.3,-58.12]],
    stairs:[{leg:0,run:9.9,top:2.3,level:-.8},{leg:1,run:7.5,top:1.6,level:-4.2}],
    bankLeg:3,run:35,hall:14,width:6.4},
  n1369465775:{lead:12.58,corners:[[-315.97,-56.1],[-289.2,-56.1],[-289.2,-66.55],[-349.3,-66.55],[-349.3,-59.21]],
    stairs:[{leg:1,run:11,fromEnd:14.5,level:-.8},{leg:2,run:7.5,top:1.6,level:-4.2}],
    bankLeg:4,run:35,hall:14,width:6.4},
  // A on Kaisaniemenkatu and B on Vilhonkatu, not the Opintoputki street
  // door at Yliopistonkatu. A carries on straight out of the hall; B
  // branches to the right as seen facing the street from the bank.
  n4435014124:{lead:14,corners:[[74,-146],[78,-188]],
    stairs:[{leg:2,run:13,top:2,level:0}],run:41,hall:14.5,width:7.35},
  // Keep the sloping walk west of the lower hall, including the returns
  // of the shopfronts beyond the line the player actually walks.
  n2246154380:{lead:8.4,corners:[[68.3,-198.8]],join:{from:[78,-188],fraction:.11333},
    rampLeg:1,run:41,hall:14.5,width:7.35},
}

interface Span {x:number; z:number; bearing:number; s:number; run:number; radius:number}
function at(span:Span,d:number) {
  const {x,z,bearing:h,radius:r}=span
  if(!r)return {px:x+Math.sin(h)*d,pz:z-Math.cos(h)*d,bearing:h}
  const angle=h+d/r
  return {px:x+r*(Math.cos(h)-Math.cos(angle)),pz:z+r*(Math.sin(h)-Math.sin(angle)),bearing:angle}
}

// Keep bearings unwrapped so a first-person camera never spins at north.
// Vertical motion belongs only on straight tangents, never on a bend.
function fillet(points:XY[],start:number){
  const spans:Span[]=[],legs:Span[]=[]
  let [x,z]=points[0], bearing=start, s=0
  function append(run:number,radius=0){
    if(!(run>0))throw Error('Central metro: approach has no room for bend')
    const span={x,z,bearing,s,run,radius}
    spans.push(span)
    if(!radius)legs.push(span)
    const p=at(span,run)
    x=p.px;z=p.pz;bearing=p.bearing;s+=run
  }
  for(let i=1;i<points.length;i++){
    const [u,v]=points[i],next=points[i+1]
    const delta=next?Math.atan2(next[0]-u,v-next[1])-bearing:0
    const turn=Math.atan2(Math.sin(delta),Math.cos(delta))
    const radius=3.3*Math.sign(turn)
    const distance=(u-x)*Math.sin(bearing)-(v-z)*Math.cos(bearing)
    append(distance-radius*Math.tan(turn/2))
    if(radius)append(turn*radius,radius)
  }
  return {legs,spans,length:s}
}

export function centralApproach(station:Station,p:DoorPose,door:Entrance){
  const plan=plans[door.id]
  if(!plan)return
  const [x,y,z]=door.landing
  const h=p.bearing+Math.PI
  const head:XY=[p.x+plan.lead*Math.sin(h),p.z-plan.lead*Math.cos(h)]
  const corners=plan.corners.slice()
  if(plan.join){
    const {from:[u,v],fraction:t}=plan.join
    corners.push([u+(x-u)*t,v+(z-v)*t])
  }
  const {legs,spans,length}=fillet([[p.x,p.z],head,...corners,[x,z]],h)
  const bank=legs[plan.bankLeg??legs.length-1]
  const last=bank.s+bank.run-plan.run-(plan.bankLeg===undefined?2.65:1.55)
  const start=last-1.6-plan.hall
  if(start<bank.s+.6)throw Error('Central metro: ticket hall does not fit '+door.id)
  const hall=furnishTicketHall(station,door.label,start,last,plan.width)
  if(door.id==='n14258325022'){
    const lift=hall.fixtures.find(o=>o.kind==='lift')
    if(lift)lift.s=last-1.59
    const panel={s:start+3.59,offset:hall.halfWidth-.29,halfS:3.64,halfOffset:.39}
    hall.obstacles=[...hall.obstacles,panel]
  }
  if(door.id==='n256267084'){
    hall.ceiling=4.94
    hall.obstacles=[...hall.obstacles,...[-3.67,1.91].map(offset=>({s:last-.83,offset,halfS:.49,halfOffset:.081}))]
  }
  if(station.id==='1000104'){
    // Keep retail and columns asymmetric; small clear circulation wing
    // left of the bank opens to the ticket machines.
    hall.fixtures=hall.fixtures.filter(o=>!(o.kind==='pillar'&&o.offset>0&&o.s<start+6))
    hall.obstacles=hall.obstacles.filter(o=>!(o.halfS===.32&&o.offset>0&&o.s<start+6))
    hall.obstacles=[...hall.obstacles,{s:start+6.265,offset:-6.35,halfS:1.9,halfOffset:.53}]
  }
  if(hall.hasCompass){
    // Leave room above the lower fare line for Asematunneli and its lights.
    hall.ceiling=6.66
    const columns=[-1,1].flatMap(k=>[last-3.1,last-15.15].map(s=>({
      s,offset:k*6.44,halfS:s<last-10?1.31:.53,halfOffset:s<last-10?1.31:.53
    })))
    hall.fixtures=hall.fixtures.filter(f=>f.kind==='reader')
    hall.obstacles=[...columns,...hall.fixtures.map(({s,offset})=>({s,offset,halfS:.24,halfOffset:.24}))]
  }
  // The Vilhonkatu approach is a sloping pedestrian passage, not a
  // second powered bank. Keep the incline on the long straight leg.
  const ramp=plan.rampLeg===undefined?undefined:legs[plan.rampLeg]
  function grade(s:number){
    if(!ramp||s<=ramp.s)return
    if(s>=ramp.s+ramp.run)return {height:0,slope:0}
    // Round the first and last metre into the horizontal landings.
    const d=s-ramp.s,rest=ramp.run-d
    const fall=p.y/(ramp.run-1)
    if(d<1)return {height:p.y-fall*d*d/2,slope:-fall*d}
    if(rest<1)return {height:fall*rest*rest/2,slope:-fall*rest}
    return {height:p.y-fall*(d-.5),slope:-fall}
  }
  let base=ramp?0:p.y
  function flight(s:number,run:number,level:number){
    const rise=level-base
    const f={s,run,rise,base,speed:escalatorSpeed(run,Math.abs(rise))}
    base=level
    return f
  }
  const flights=(plan.stairs??[]).map(({leg,run,top,fromEnd,level})=>{
    const a=legs[leg]
    // Both side banks start 1.6 m beyond the lip of the common bank.
    const inset=plan.bankLeg!==undefined&&leg===plan.bankLeg-2
      ?bank.x-(last-bank.s)-a.x+top!:top??a.run-run-fromEnd!
    return flight(a.s+inset,run,level)
  })
  flights.push(flight(last,plan.run,y))
  const breaks=[...spans.map(a=>a.s),length]
  function pose(s:number){
    const a=spans.find(a=>s<a.s+a.run)??spans[spans.length-1]
    if(s===length)return {px:x,pz:z,bearing:a.bearing}
    return at(a,s-a.s)
  }
  return {pose,breaks,flights,hall,length,grade}
}
