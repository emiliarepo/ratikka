import {Group} from 'three'
import {footprint} from '../../parts/access/footprint.js'
import {inclinedLift,inclineCarEnd} from '../../parts/access/inclined-lift.js'
import {orientedLift} from '../../parts/access/lift-car.js'
import type {StreetPortal} from '../../parts/access/street-portal.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../../parts/escalator/index.js'
import type {Point} from '../../parts/platforms/frame.js'
import {insideFloor,type HallFloor} from '../west/contact.js'
import type {createFinnooWest,finnooWestPlan} from './west.js'

type West=ReturnType<typeof finnooWestPlan>
type Pair=[number,number]

// Espoo 7480/002A, upper deck and lower plaza. C uses the local MML sample.
export const finnooLevels:Readonly<Record<'A'|'B'|'C',number>>={A:9.7,B:3.4,C:2.04}
export const meritieRise=34.5

export function axis([x,z]:Pair,a:number,b:number){
  const length=Math.hypot(a,b),dx=a/length,dz=b/length
  const world=(u:number,y:number,v:number):Point=>[x+dx*u-dz*v,y,z+dz*u+dx*v]
  const local=(X:number,Z:number):Pair=>[(X-x)*dx+(Z-z)*dz,(Z-z)*dx-(X-x)*dz]
  return {world,local,dx,dz}
}

// OSM 1107365163/64 and 1563523062/63, projected by compiler.metro_finnoo_access.
// The long bank starts midway between the two outer traces. The local axis
// starts at B and follows the facade towards A. Only the long rise is published.
const long=axis([-13062.57055,1896.8481],-55.165,36.453),run=66.12
export const meritieOpening=footprint([[[-20,-3.1],[0,-3.1],[0,5.7],[-20,5.7]].map(([u,v]):Pair=>{
  const [x,,z]=long.world(run+u,0,v)
  return [x,z]
})],-8,6)

export function meritiePlan(west:West){
  const hall=axis([-13148.4135,1954.3186],-27.0094,-5.28)
  const {high:V,levels:{A,B}}=west
  const paths={
    A:[hall.world(29.25,A,8.82),hall.world(36,A,8.82),hall.world(36,A,14.95),hall.world(50,A,14.95)],
    B:[hall.world(0,B,0),hall.world(0,B,-3.09),hall.world(0,B,-4.6)],
  }
  // Länsimetro quotes a frame length of about 78 m. The comb-to-comb
  // horizontal span follows the mapped traces, independently of the frame.
  const foot=6.35,head=19.12,centre=9.35
  const lift=4.5,cars=[4.45,6.62],depth=1.1,shaft=12.7
  function endAt(u:number,v:number,frame:Pick<West,'local'>):Pair{
    const [x,,z]=long.world(u,0,v)
    const [a,b]=frame.local(x,z)
    return [a,b]
  }
  const passage:HallFloor={y:V,open:[0,4],plan:[
    [20,-west.wall],[west.end,-west.wall],[west.end,-14],[28,-20],
    endAt(0,5.7,west),endAt(0,-3.1,west),[24,-31],[20,-17],
  ]}
  const lower:HallFloor={y:B,open:[0,4,6,9],plan:[
    endAt(run,-3.1,hall),endAt(run,5.7,hall),[-5,17.2],[foot,17.2],[foot,11.15],
    [foot,7.55],[shaft-depth,7.55],[shaft-depth,3.35],[shaft-depth,0],
    [2.4,0],[-2.4,0],[-10,0],
  ]}
  const upper:HallFloor={y:A,open:[0,2,6],plan:[
    [shaft+depth,3.35],[shaft+depth,7.55],[head,7.55],[head,11.15],
    [head,17.2],[29.25,17.2],[29.25,11.22],[29.25,6.42],[29.25,0],[shaft+depth,0],
  ]}
  // OSM 21457927. Leave a two-metre break for the public stair in the deck.
  const rail:Pair[]=[[29.25,5.42],[37.9,5.42],[38.18,8.83],[37.93,9.89],[38.07,11.29],[39.2,12.14],
    [41,12.18],[43,12.18],[47.83,12.19],[49.29,11.99],[49.73,11.29],[49.86,10.16]]
  const approaches:HallFloor[]=[
    {y:B,open:[0,3,4,5,6],plan:[[-2.4,0],[2.4,0],[29.25,0],[29.25,17.19],[51,17.19],
      [51,-5],[-6,-5],[-6,0]]},
    {y:A,open:[0,8],plan:[[29.25,11.22],[29.25,6.42],
      ...rail,[51,10.16],[51,17.19],[29.25,17.19]]},
  ]
  // Three flights around an open centre, with level turns (Espoo 7480/401).
  // Each rectangle owns both its tread surface and the walkable contact.
  const stair:{x:number;z:number;w:number;d:number;y:number}[]=[]
  const count=12,step=(A-B)/(3*count)
  function flight(x:number,z:number,dx:number,dz:number,start:number){
    for(let i=0;i<count;i++)stair.push({x:x+dx*(i+.5),z:z+dz*(i+.5),
      w:Math.abs(dx)||2,d:Math.abs(dz)||2,y:start+i+1===3*count?B:A-step*(start+i+1)})
  }
  flight(42,12.18,0,-.3,0)
  stair.push({x:42,z:7.58,w:2,d:2,y:A-step*count})
  flight(43,7.58,.3,0,count)
  stair.push({x:47.6,z:7.58,w:2,d:2,y:A-step*2*count})
  flight(47.6,6.58,0,-.3,2*count)
  const piers:Pair[]=[[30.1,6.3],[30.1,16.3],[37,6.3],[37,16.3],[44,13.3],[44,16.3],
    [50.4,11.4],[50.4,16.3]]
  const mast:Pair=[44.7,10],pylon:Pair=[7.6,-3.9]
  const racks=Array.from({length:9},(_,i)=>8+i*1.1)
  const posts:Point[]=[[34.25,A,5.7],[34.25,A,11.94],[-5.4,B,-1.6],[5.4,B,-1.6]]
  function glass(u:number,v:number,y:number){
    const jamb=(d:number)=>Math.abs(d)>1.08&&Math.abs(d)<2.65
    return Math.abs(y-B)<.24&&Math.abs(v)<.26&&jamb(u)||
      Math.abs(y-A)<.24&&Math.abs(u-29.25)<.26&&jamb(v-8.82)
  }
  function plaza(u:number,v:number,y:number){
    if(glass(u,v,y))return
    if(Math.abs(y-B)<.21){
      if(Math.hypot(u-mast[0],v-mast[1])<.52||Math.hypot(u-pylon[0],v-pylon[1])<.34)return
      if(Math.abs(v+1)<.76&&racks.some(x=>Math.abs(u-x)<.29))return
      if(piers.some(([x,z])=>Math.abs(u-x)<.6&&Math.abs(v-z)<.6))return
    }
    if(u>=40.74&&u<=48.86&&v>=2.72&&v<=12.44){
      for(const {x,z,w,d,y:h} of stair){
        const a=Math.abs(x-u),b=Math.abs(z-v)
        if(a>w/2+1e-8||b>d/2+1e-8||Math.abs(y-h)>=.21)continue
        if(w===2&&d===2){
          if(x===42?(u<41.26||v<6.84):(u>48.34||v>8.32))return
        }else if(w===2?a>.74:b>.74)return
        return h
      }
      // A walker below the stair needs full headroom under the stringers.
      if(Math.abs(y-B)<.21&&stair.some(({x,z,w,d,y:h})=>
        Math.abs(x-u)<w/2+.24&&Math.abs(z-v)<d/2+.24&&
        (h>B&&h-B<2.25+.32||w===2&&d===2)))return
    }
    for(const deck of approaches){
      if(Math.abs(y-deck.y)>.21||!insideFloor(deck,u,v))continue
      if(posts.some(([a,h,b])=>h===deck.y&&Math.hypot(u-a,v-b)<.36))return
      return deck.y
    }
  }
  /** Level ground at B runs out to the street, and the deck at A onto the bridge. The building and its fittings do not. */
  function leavesPlaza([u,v]:Pair,y:number){
    if(Math.abs(y-A)<.21)return u>50.7&&v>10.44&&v<16.84
    return Math.abs(y-B)<.21&&!(v> -.26&&u<29.5)&&!(u>= -6&&u<=51&&v> -5&&v<=17.19)
  }
  const flights=[
    {axis:long,start:0,run,low:V,rise:B-V,lanes:[-1.8,0,1.8]},
    {axis:hall,start:foot,run:head-foot,low:B,rise:A-B,lanes:[centre-.9,centre+.9]},
  ]
  return {long,hall,paths,V,B,A,run,foot,head,centre,lift,cars,depth,shaft,passage,lower,upper,approaches,rail,stair,piers,mast,pylon,racks,leavesPlaza,posts,glass,plaza,flights}
}
export type Meritie=ReturnType<typeof meritiePlan>

export function createMeritie(group:Group,west:West,quality:'light'|'high'){
  const plan=meritiePlan(west)
  const {long,hall,V,B,A,run,lift,cars,depth,shaft,passage,lower,upper,plaza,flights}=plan
  const incline=inclinedLift({toe:long.world(inclineCarEnd,V,lift),head:long.world(run-inclineCarEnd,B,lift),
    first:1,glazedDoors:true,name:'Finnoo · Meritie',upper:'B · Meritie',lower:'V · Metro'}).create()
  group.add(incline.group)
  const lifts=cars.map((v,i)=>{
    const [x,,z]=hall.world(shaft,0,v)
    const car=orientedLift({cx:0,cz:0,width:.97,depth,door:.66,levels:[A,B],upperSide:1,
      travel:6,glazed:true,atBottom:true,name:'Meritie A–B '+(i+1),cab:'Meritie '+(i+1),
      destinations:['A · Meritie','B · Metro']},[x,z],[hall.dx,hall.dz])
    group.add(car.group)
    return car
  })
  const banks=flights.map(({axis,start,run,rise,low,lanes})=>{
    const bank=createEscalator({run,rise,width:1.8*lanes.length,lanes:lanes.length,skirt:'metal',quality})
    bank.group.position.set(...axis.world(start,low,lanes[0]+.9))
    bank.group.rotation.y=Math.atan2(-axis.dz,axis.dx)
    group.add(bank.group)
    return bank
  })
  function belt(x:number,z:number){
    for(const {axis,start,run,rise,low,lanes} of flights){
      const [u,v]=axis.local(x,z),d=u-start
      if(d<0||d>run)continue
      const lane=lanes.findIndex(c=>Math.abs(c-v)<.39)
      if(lane<0)continue
      const speed=(lane===0?-1:1)*escalatorSpeed(run,rise)
      return {y:low+escalatorHeight(d,run,rise),x:axis.dx*speed,z:axis.dz*speed}
    }
  }
  const floor:StationContact['floor']=(p,x,z)=>{
    const car=incline.contact.floor(p,x,z)
    if(car!==undefined)return car
    const step=belt(x,z)
    if(step&&Math.abs(step.y-p[1])<.24)return step.y
    const [u,v]=hall.local(x,z)
    if(plan.glass(u,v,p[1]))return
    const outside=plaza(u,v,p[1])
    if(outside!==undefined)return outside
    if(Math.abs(p[1]-B)<.24&&insideFloor(lower,u,v))return B
    if(Math.abs(p[1]-A)<.24&&insideFloor(upper,u,v))return A
    const [a,b]=west.local(x,z)
    if(Math.abs(p[1]-V)<.24&&insideFloor(passage,a,b))return V
  }
  return {plan,lifts,incline,floor,carry([x,y,z]:Point){
    const step=belt(x,z)
    if(step&&Math.abs(step.y-y)<.24)return {x:step.x,z:step.z}
  },update(seconds:number){for(const bank of banks)bank.update(seconds)},dispose(){
    incline.dispose()
    for(const bank of banks)bank.dispose()
  }}
}

// Both doors share the existing hall, lift state and disposal owner.
export function meritiePortals(scene:ReturnType<typeof createFinnooWest>,surfaceKey:string):StreetPortal[]{
  const {group,contact,update,dispose,meritie:{hall,paths,plaza,glass,leavesPlaza}}=scene
  const {dx,dz}=hall
  const shared={
    station:'2000107',streetName:'Meritie 10',roomName:'Finnoo · Meritie',surfaceKey,
    group,contact,update,dispose,pavementApron:.75,facadeHalfWidth:2.4,
    contains:(p:Point)=>!!contact.ownsFloor?.(p),
    terrainCut:()=>'',
    streetSurface(x:number,z:number,y:number){
      const floor=plaza(...hall.local(x,z),y)
      if(floor!==undefined)return {x,y:floor,z,blocked:false,kind:'metro-access'}
    },
    streetMove(from:Point,x:number,z:number){
      const [u,v]=hall.local(x,z)
      const floor=plaza(u,v,from[1])
      if(floor!==undefined)return floor
      if(glass(u,v,from[1]))return false
      if(plaza(...hall.local(from[0],from[2]),from[1])!==undefined&&!leavesPlaza([u,v],from[1]))return false
    },
  }
  return [
    {...shared,label:'A',entrance:'n14231558796',streetStart:paths.A.at(-1)!,
      threshold:{point:paths.A[0],outward:Math.atan2(dx,-dz),halfWidth:1.3}},
    {...shared,label:'B',entrance:'n10110998633',streetStart:paths.B.at(-1)!,
      threshold:{point:paths.B[0],outward:Math.atan2(dz,dx),halfWidth:1.3}},
  ]
}
