import {Group} from 'three'
import {inclinedLift,inclineCarEnd} from '../access/inclined-lift.js'
import {orientedLift} from '../access/lift-car.js'
import type {StreetPortal} from '../access/street-portal.js'
import type {StationContact} from '../access/walk-surface.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import type {Point} from '../stations/frame.js'
import {insideFloor,type HallFloor} from '../west/contact.js'
import {finishMeritie} from './meritie-view.js'
import type {createFinnooWest,finnooWestPlan} from './west.js'

type West=ReturnType<typeof finnooWestPlan>
type Pair=[number,number]

function axis([x,z]:Pair,a:number,b:number){
  const length=Math.hypot(a,b),dx=a/length,dz=b/length
  const world=(u:number,y:number,v:number):Point=>[x+dx*u-dz*v,y,z+dz*u+dx*v]
  const local=(X:number,Z:number):Pair=>[(X-x)*dx+(Z-z)*dz,(Z-z)*dx-(X-x)*dz]
  return {world,local,dx,dz}
}

// OSM 1107365163/64 and 1563523062/63, projected by compiler.metro_finnoo_access.
// The long bank starts midway between the two outer traces. The local axis
// starts at B and follows the facade towards A. Only the long rise is published.
export function meritiePlan(west:West){
  const long=axis([-13062.57055,1896.8481],-55.165,36.453)
  const hall=axis([-13148.4135,1954.3186],-27.0094,-5.28)
  const V=west.high,B=V+34.5,A=B+5.6
  // Länsimetro quotes a frame length of about 78 m. The comb-to-comb
  // horizontal span follows the mapped traces, independently of the frame.
  const run=66.12,foot=6.35,head=19.12,centre=9.35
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
  // Keep the walk north of the outside stair void (OSM relation 21457927).
  // The lower strip ends inside way 1107365153, before Ridarinreitti.
  const rail:Pair[]=[[29.25,5.42],[37.9,5.42],[38.18,8.83],[37.93,9.89],[38.07,11.29],[39.2,12.14],
    [40.84,12.17],[47.83,12.19],[49.29,11.99],[49.73,11.29],[49.86,10.16]]
  const approaches:HallFloor[]=[
    {y:B,open:[0],plan:[[-2.4,0],[2.4,0],[6,0],[6,-10.35],[-6,-10.35],[-6,0]]},
    {y:A,open:[0],plan:[[29.25,11.22],[29.25,6.42],
      ...rail,[51,10.16],[51,17.19],[29.25,17.19]]},
  ]
  const posts:Point[]=[[34.25,A,5.7],[34.25,A,11.94],[-5.4,B,-1.6],[5.4,B,-1.6]]
  function glass(u:number,v:number,y:number){
    const jamb=(d:number)=>Math.abs(d)>1.08&&Math.abs(d)<2.65
    return Math.abs(y-B)<.24&&Math.abs(v)<.26&&jamb(u)||
      Math.abs(y-A)<.24&&Math.abs(u-29.25)<.26&&jamb(v-8.82)
  }
  function plaza(u:number,v:number,y:number){
    if(glass(u,v,y))return
    for(const deck of approaches){
      if(Math.abs(y-deck.y)>.17||!insideFloor(deck,u,v))continue
      if(posts.some(([a,h,b])=>h===deck.y&&Math.hypot(u-a,v-b)<.36))return
      return deck.y
    }
  }
  const flights=[
    {axis:long,start:0,run,low:V,rise:B-V,lanes:[-1.8,0,1.8]},
    {axis:hall,start:foot,run:head-foot,low:B,rise:A-B,lanes:[centre-.9,centre+.9]},
  ]
  return {long,hall,V,B,A,run,foot,head,centre,lift,cars,depth,shaft,passage,lower,upper,approaches,rail,posts,glass,plaza,flights}
}
export type Meritie=ReturnType<typeof meritiePlan>

export function createMeritie(group:Group,west:West,quality:'light'|'high'){
  const plan=meritiePlan(west)
  const {long,hall,V,B,A,run,lift,cars,depth,shaft,passage,lower,upper,plaza,flights}=plan
  const incline=inclinedLift({toe:long.world(inclineCarEnd,V,lift),head:long.world(run-inclineCarEnd,B,lift),
    first:1,glazedDoors:true,name:'Finnoo · Meritie',hint:'V / B',upper:'B · Meritie',lower:'V · Metro'}).create()
  group.add(incline.group)
  const lifts=cars.map((v,i)=>{
    const [x,,z]=hall.world(shaft,0,v)
    const car=orientedLift({cx:0,cz:0,width:.97,depth,door:.66,levels:[A,B],upperSide:1,
      travel:6,glazed:true,atBottom:true,name:'Meritie A–B '+(i+1),cab:'Meritie '+(i+1),
      hint:'Meritie · A / B',destinations:['A · Meritie','B · Metro']},[x,z],[hall.dx,hall.dz])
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
  const finish=finishMeritie(group,west,plan)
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
    finish()
  }}
}

// Both doors share the existing hall, lift state and disposal owner.
export function meritiePortals(scene:ReturnType<typeof createFinnooWest>,surfaceKey:string):StreetPortal[]{
  const {group,contact,update,dispose,meritie:{hall,A,B,plaza,glass}}=scene
  const {dx,dz,world}=hall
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
      if(glass(u,v,from[1])||plaza(...hall.local(from[0],from[2]),from[1])!==undefined)return false
    },
  }
  return [
    {...shared,label:'A',entrance:'n14231558796',streetStart:world(50,A,14.95),
      threshold:{point:world(29.25,A,8.82),outward:Math.atan2(dx,-dz),halfWidth:1.3}},
    {...shared,label:'B',entrance:'n10110998633',streetStart:world(-.3,B,-9.6),
      threshold:{point:world(0,B,0),outward:Math.atan2(dz,dx),halfWidth:1.3}},
  ]
}
