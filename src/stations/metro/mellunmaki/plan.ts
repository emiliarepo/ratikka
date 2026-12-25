import type {Approach} from '../../parts/access/approach.js'
import {footprint} from '../../parts/access/footprint.js'
import {stationFrame,type Station,type Point} from '../../parts/platforms/frame.js'

export const myllypuro='1000112',kontula='1000113',mellunmaki='1000114'

// x is the foot of the stairs on the boarding floor. Sign points towards the street.
const layouts:Record<string,readonly [labels:string,x:number,sign:1|-1,run:number,lift:number][]>={
  [myllypuro]:[['A',-4.7,-1,13.5,-2.84]],
  [kontula]:[['D',32,-1,11,36.78],['C',80,-1,11,62.12],['AB',146.6,1,11,144.64]],
  [mellunmaki]:[['A',-7,-1,13,-12.89],['B',155,1,8,161.76]],
}

export function stationPlan(station:Station){
  const frame=stationFrame(station),{length,world}=frame
  const [ox,oy,oz]=world([0,0,0]),[x1,,z1]=world([1,0,0]),dx=x1-ox,dz=z1-oz
  function local([x,y,z]:Point):Point{
    return [(x-ox)*dx+(z-oz)*dz,y-oy,(z-oz)*dx-(x-ox)*dz]
  }
  const banks=layouts[station.id]?.map(([labels,x,sign,run,lift])=>{
    const doors=station.entrances.filter(e=>labels.includes(e.label)).map(e=>{
      const [u,h,v]=local([e.x,e.y,e.z])
      const side=station.id===kontula&&['B','C'].includes(e.label)
      const reach=station.id===mellunmaki?9:side?4:e.label==='A'&&station.id===myllypuro?8:4
      return {id:e.id,label:e.label,u,h,v,side,du:side?0:sign,dv:side?-1:0,reach}
    })
    const h=doors[0].h,end=x+sign*run
    const l=Math.min(x-2,lift-3,end-4,...doors.map(d=>d.u-2)),r=Math.max(x+2,lift+3,end+4,...doors.map(d=>d.u+2))
    const back=station.id===myllypuro?-9.4:Math.min(-3,...doors.map(d=>d.v-1.6))
    const front=station.id===myllypuro?8.2:labels==='AB'?7.2:station.id===mellunmaki&&labels==='B'?8:3
    const lanes=labels==='D'?0:station.id===mellunmaki?1:station.id===myllypuro?3:2
    // The hall's outer wall stands beyond the portal at the mapped entrance.
    const outer=doors.map(d=>({...d,out:d.side?d.v-back:sign<0?d.u-l:r-d.u,halfWidth:d.side?2.5:1.55,
      wall:d.side?[l,r]:[back,front],
      span:station.id===myllypuro?7:station.id===mellunmaki?5.4:6.4}))
    return {lanes,labels,x,sign,run,h,end,lift,l,r,back,front,doors:outer}
  })
  const start=Math.min(0,...banks.map(b=>Math.min(b.lift,b.x,b.h<0?b.end:b.x)-3))
  const finish=Math.max(length,...banks.map(b=>Math.max(b.lift,b.x)+3))
  return {station,world,local,oy,length,half:frame.half(0),banks,start,finish,approach:approaches(station.id,banks)}
}
export type Plan=ReturnType<typeof stationPlan>
export type Bank=Plan['banks'][number]
/** The room of a station from below its tracks to its ceiling. The game takes the ground out of it. */
export function stationRoom({world,half,start,finish,banks,oy}:Plan){
  const width=half+3.76,l=Math.min(start,...banks.map(b=>b.l)),r=Math.max(finish,...banks.map(b=>b.r))
  const corners=([[l,-width],[r,-width],[r,width],[l,width]] as const).map(([u,v]):[number,number]=>{
    const [x,,z]=world([u,0,v])
    return [x,z]
  })
  return footprint([corners],oy-1.42,oy+4.4)
}
export const inHall=(b:Bank,x:number,z:number)=>x>=b.l&&x<=b.r&&z>=b.back&&z<=b.front
export const inLift=(b:Bank,x:number,z:number)=>Math.abs(x-b.lift)<=1&&Math.abs(z+1.35)<=.88
export const onSteps=(b:Bank,x:number,z:number)=>x>=Math.min(b.x,b.end)&&x<=Math.max(b.x,b.end)&&z>=(b.lanes===3?-1.86:-.23)&&z<=(b.lanes===3?1.86:2.26)
export type Door=Bank['doors'][number]
function fromDoor(d:Door,x:number,z:number){
  return {along:(x-d.u)*d.du+(z-d.v)*d.dv,across:Math.abs((z-d.v)*d.du-(x-d.u)*d.dv)}
}
/** The paving outside the outer wall. The hall floor covers the rest. */
export function apron(d:Door,x:number,z:number){
  const {along,across}=fromDoor(d,x,z)
  return along>=d.out-.3&&along<=d.reach&&across<2.5
}
/** The panes beside the portal, and the outer wall beside its opening. */
export function glazed(d:Door,x:number,z:number){
  const {along,across}=fromDoor(d,x,z),side=d.side?x:z
  return Math.abs(along)<.28&&across>1.36&&across<d.span/2+.22||
    Math.abs(along-d.out)<.28&&across>d.halfWidth-.22&&side>d.wall[0]-.3&&side<d.wall[1]+.3
}

// Street decks follow the mapped footways. Their far ends meet the packed
// ground, whose levels were sampled beside each path.
function approaches(id:string,banks:readonly {labels:string;h:number;l:number;r:number;back:number;front:number;doors:readonly {label:string;u:number;v:number}[]}[]):Approach{
  const [first]=banks,h=first.h
  const door=(label:string)=>banks.flatMap(b=>b.doors).find(d=>d.label===label)!
  if(id===myllypuro){
    // Myllyaukio, way 459154085. The square falls towards the bus stops.
    const sett=0xb3aaa0,l=first.l
    return {pads:[
      {l:-44,r:l,back:-15,front:10.9,y:h,rails:false,skirt:{south:-3},color:sett},
      {l,r:-30,back:-15,front:first.back,y:h,rails:false,skirt:{east:-2,north:3.5},color:sett},
      {l,r:-32,back:8.2,front:10.9,y:h,rails:false,skirt:{east:-2,south:-2},color:sett},
    ],ways:[
      {points:[[-44,h,-2.05],[-54.5,3.88,-2.05]],half:12.95,rails:false,color:sett},
      {points:[[-36.5,h,-15],[-36.5,4.62,-22.6]],half:6.5,rails:false,color:sett},
      {points:[[-38,h,10.9],[-38,4.02,17]],half:6,rails:false,color:sett},
    ]}
  }
  if(id===kontula){
    const b=door('B'),c=door('C'),d=door('D'),ab=banks.find(bank=>bank.labels==='AB')!
    return {pads:[
      // Ostaribulevardi, way 177445829.
      {l:ab.r,r:180.4,back:-26,front:7.4,y:h,skirt:{east:4.9},color:0xa7a29a},
      {l:b.u-2.6,r:b.u+2.6,back:ab.back-1.4,front:ab.back,y:h,rails:false},
      {l:c.u-2.7,r:c.u+2.7,back:banks[1].back-1.2,front:banks[1].back,y:h},
      {l:d.u-3.7,r:first.l,back:-3,front:3,y:h},
    ],ways:[
      {points:[[177,h,-26],[176.4,5.75,-33.5],[175,6.05,-40]],half:3.4,color:0xa7a29a},
      {points:[[177,h,7.4],[176.4,4.8,13.6]],half:3.4,color:0xa7a29a},
      // The mapped mall corridor beyond B, then the square outside it.
      {points:[[b.u,h,ab.back-1.4],[b.u,h,-36],[144.3,6.15,-45.5]],half:2.6,piers:-1,roof:'enclosed'},
      // Way 35361682 under the canopy mapped as 1254942149.
      {points:[[c.u,h,banks[1].back-1.2],[66,h,-27]],half:2.7,piers:-1,roof:'open'},
      {points:[[66,h,-27],[66,5.32,-31.5]],half:2.7},
      // The Kontulankaari cycle bridge, ways 694262751 and 35361658.
      {points:[[24,5.3,-34.5],[22.5,h,-28.5],[17,h,-23],[13,h,-18.5],[11,h,0],[13.6,3.72,24]],half:1.75,piers:-1.5},
    ],joins:banks}
  }
  return {pads:[
    {l:-40.7,r:first.l,back:-3.1,front:3,y:first.h,rails:false,color:0xb5b1a8},
    {l:banks[1].r,r:175,back:-9.8,front:8,y:banks[1].h,rails:false,skirt:{south:2.6,east:2.6},color:0xb0a89f},
  ],ways:[{points:[[175,banks[1].h,-.9],[179.2,4.23,-.9]],half:8.9,rails:false,color:0xb0a89f}]}
}
