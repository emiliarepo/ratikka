import {escalatorSpeed} from '../../parts/escalator/index.js'
import {furnishTicketHall} from '../../parts/passage/hall.js'
import {stationFrame,type Entrance,type Station} from '../../parts/platforms/frame.js'

export const AALTO='2000102'
export const AALTO_CAMPUS='n4050038154'
export const AALTO_TIETOTIE='n4104851062'
type XY=readonly [number,number]
interface Approach {entrance:string;x:number;y:number;z:number;bearing:number}
interface Segment {s:number;x:number;z:number;bearing:number;radius:number;length:number}
export interface AaltoFlight {s:number;liftLead:number;run:number;base:number;rise:number;speed:number;lanes:2|3}
export interface AaltoLevels {machines:readonly {s:number;offset:number}[];door:'A'|'B';halls:[number,number];flights:AaltoFlight[];landings:[number,number];length:number}

// ALA vertical schedule and OSM projected axes, tested against the packed
// −16.5 m deck. The absolute vertical datum of the ALA sheet is unconfirmed.
export const aaltoLevels={aHall:-.5,bCorridor:-12,aUpper:17.586,aLower:27.338,bUpper:34.504,bLower:11.652}
const aTurn:XY=[-6694.4,-1641.6],aBendX=-6708.6
const bTurn:XY=[-6922.10872,-1743.13259], bBend:XY=[-6866.3,-1646.58]
const arctan=(a:XY,b:XY)=>Math.atan2(b[0]-a[0],a[1]-b[1])

// Inward headings of the real first vestibules, from the entrance that the
// walker will actually reach. Orient the exit camera independently of any
// background building façades that may need a small cosmetic insert.
export function aaltoBearing(id:string,x:number,z:number){
  return Math.atan2(x-(id===AALTO_CAMPUS?aTurn:bTurn)[0],(id===AALTO_CAMPUS?aTurn:bTurn)[1]-z)
}

function curves(start:XY,via:XY[],end:XY,radii:number[]){
  const points=[start,...via,end],spans:Segment[]=[],legs:Segment[]=[]
  let s=0,bearing=arctan(start,points[1]),trim=0
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[u,v]=points[i]
    const next=i<points.length-1?arctan(points[i],points[i+1]):bearing
    const theta=Math.atan2(Math.sin(next-bearing),Math.cos(next-bearing))
    const r=(radii[i-1]??3.4)*Math.sign(theta),cut=r*Math.tan(theta/2)
    const length=Math.hypot(u-x,v-z)-trim-cut
    if(length<.1)throw Error('Aalto passage has no room for bend '+i)
    const straight={s,x:x+trim*Math.sin(bearing),z:z-trim*Math.cos(bearing),bearing,radius:0,length}
    legs.push(straight);spans.push(straight);s+=length
    if(r){
      spans.push({s,x:u-cut*Math.sin(bearing),z:v+cut*Math.cos(bearing),bearing,radius:r,length:r*theta})
      s+=r*theta
    }
    bearing+=theta
    trim=cut
  }
  const length=s
  const pose=(at:number)=>{
    if(at>=length)return {px:end[0],pz:end[1],bearing}
    const q=spans.findLast(p=>p.s<=at)!,d=at-q.s,h=q.bearing,r=q.radius
    if(!r)return {px:q.x+d*Math.sin(h),pz:q.z-d*Math.cos(h),bearing:h}
    const angle=h+d/r
    return {px:q.x+r*(Math.cos(h)-Math.cos(angle)),pz:q.z+r*(Math.sin(h)-Math.sin(angle)),bearing:angle}
  }
  return {length,pose,legs,breaks:[...spans.map(p=>p.s),length]}
}

export function aaltoApproach(station:Station,p:Approach,door:Entrance){
  if(station.id!==AALTO||(p.entrance!==AALTO_CAMPUS&&p.entrance!==AALTO_TIETOTIE))return
  const a=p.entrance===AALTO_CAMPUS
  const [x,y,z]=door.landing
  const b:XY=[aBendX,z+.0747*(aBendX-x)]
  const {length,pose,legs,breaks}=curves([p.x,p.z],a?[aTurn,b]:[bTurn,bBend],[x,z],a?[3.5,3.8]:[2.72,4.2])
  const pick=a?legs[1]:legs[0]
  const hallStart=pick.s+(a?.48:2.05),hallEnd=pick.s+pick.length-.55
  const hall=furnishTicketHall(station,a?'A':'B',hallStart,hallEnd,a?6.48:4.85)
  hall.ceiling=a?7.46:4.21
  hall.hasShops=false
  const machine={s:7.36,offset:2.79}
  const readers=a?[-5.98,-4.16,-2.36,1.52,3.54]:[-2.92,-1.66,.69,2.14]
  hall.fixtures=readers.map(offset=>({kind:'reader',s:a?hallEnd-3.54:17.65,offset,facing:a&&offset>0?-1:1}))
  const obstacles=hall.fixtures.filter(o=>o.kind==='reader').map(({s,offset})=>({s,offset,halfS:.24,halfOffset:.24}))
  if(!a)obstacles.push({...machine,halfS:.48,halfOffset:.4})
  hall.obstacles=obstacles
  let level=p.y
  const flights:AaltoFlight[]=[]
  function flight(leg:number,offset:number,run:number,target:number,lanes:2|3,liftLead=0){
    const t=legs[leg]
    if(offset<liftLead||t.length-offset-run<.25)throw Error('Aalto flight does not fit '+p.entrance)
    const rise=target-level
    flights.push({s:t.s+offset,liftLead,run,base:level,rise,speed:escalatorSpeed(run,Math.abs(rise)),lanes})
    level=target
  }
  if(a){
    flight(0,21.5,aaltoLevels.aUpper,aaltoLevels.aHall,3)
    flight(2,.62,aaltoLevels.aLower,y,3)
  }else{
    flight(1,.86,aaltoLevels.bUpper,aaltoLevels.bCorridor,3)
    const leg=legs[2],[px,,pz]=stationFrame(station).world([0,0,0])
    const platform=(px-leg.x)*Math.sin(leg.bearing)-(pz-leg.z)*Math.cos(leg.bearing)
    flight(2,platform-3.25-aaltoLevels.bLower,aaltoLevels.bLower,y,3,13.7)
  }
  const landing:[number,number]=[flights[1].s+flights[1].run,length]
  const machines=a?[]:[machine,{s:flights[0].s+flights[0].run+4.21,offset:8.38}]
  const details:AaltoLevels={machines,door:a?'A':'B',halls:[hallStart,hallEnd],flights,landings:landing,length}
  const grade=()=>undefined
  return {length,pose,flights,breaks,hall,grade,details}
}
