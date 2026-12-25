import type {Group} from 'three'
import {xyz,type Batch,type LinePose,type Point} from '../../render/mesh.js'
import {accessDeck,type Access} from './access.js'
import {moving,type Walker} from './moving-stair.js'
import {railing} from './passages.js'
import type {StationBatch} from './station-batch.js'
import type {StationLift} from './station-lifts.js'
import {carries,openSides,type Strip} from './walk-rails.js'

/** Metres across the tracks to the east, height, metres along them to the north. The hall stands around 0, 0. */
type Spot=readonly [r:number,y:number,s:number]

/** The floors of the hall and of the landing inside Dixi, the first floor. */
export const HALL=31.022,FIRST=25.65

/** The switchback stairs in the glass towers, from the hall to the ground. Each turn has a landing. */
export const switchbacks=[
  {id:'north23',foot:20.22,line:[[-22.9,13.3],[-22.9,25.8],[-19.3,25.8],[-19.3,18.2],[-21.7,18.2],[-21.7,23.4],[-20.1,23.4],[-20.1,16.8],[-20.1,15]]},
  {id:'north45',foot:20.22,line:[[-4.6,13.3],[-4.6,25.6],[-1.1,25.6],[-1.1,18.8],[-3.5,18.8],[-3.5,24.2],[-1.8,24.2],[-1.8,17.4],[-1.8,15]]},
  {id:'east6',foot:20.16,line:[[15.4,-13.3],[15.4,-26.5],[13.6,-26.5],[13.6,-19.5],[15.2,-19.5],[15.2,-25.5],[13.65,-25.5],[13.65,-19.4],[13.65,-18]]},
  {id:'east',foot:19.84,line:[[33.3,-13.3],[33.3,-26.5],[31.5,-26.5],[31.5,-19.6],[33.4,-19.6],[33.4,-25.6],[31.6,-25.6],[31.6,-19.3],[31.6,-17]]}
] as const satisfies readonly {id:string,foot:number,line:readonly (readonly [r:number,s:number])[]}[]
/** Across a flight in a tower, and the depth of a landing. */
const LANE=1.5,TURN=1.4

/** The lifts through the floor of the hall, and Dixi's lift. `up` and `down` point from the car to its doors. */
export const hallLifts=[
  {id:'n3288383095',at:[-20.7,0],foot:20.19,up:[0,1],to:'2–3'},
  {id:'n3288383092',at:[-4.7,.2],foot:20.19,up:[0,1],to:'4–5'},
  {id:'n3288383088',at:[15.4,.4],foot:20.19,up:[-1,0],to:'6'},
  {id:'n12617590053',at:[15.4,-3.1],foot:20.19,up:[-1,0],to:'6'}
] as const
const dixiLift={id:'n3293095423',at:[-41.3,17.5],foot:20.22,up:[0,-1]} as const
/** Half of a lift shaft, beside and before its doors. */
export const SHAFT={side:1.12,front:1.38} as const

/** The way from the west end of the hall down to the landing inside Dixi. */
export const westWell={r:[-39.6,-24.65],s:[-1.55,4.45]} as const

/** The stairs down to Ratatie in the southwest start here and lead this way. */
const SW={foot:[-56.8,-30.7],way:[-.5136,-.858],run:13.4,y:19.62} as const
const southwest=(along:number,right:number,y:number):Spot=>
  [SW.foot[0]+SW.way[0]*along-SW.way[1]*right,y,SW.foot[1]+SW.way[1]*along+SW.way[0]*right]

const belts:readonly {id:string,foot:Spot,head:Spot}[]=[
  {id:'w395613731',foot:[-36.5,FIRST,.1],head:[-24.6,HALL,.1]},
  {id:'w395613733',foot:[-45.9,19.84,33.9],head:[-45.9,FIRST,20.3]},
  {id:'w1146902838',foot:southwest(0,-.95,SW.y),head:southwest(-SW.run,-.95,FIRST)}
]
const stairs:readonly {id:string,width:number,foot:Spot,head:Spot}[]=[
  {id:'w395613731',width:2.2,foot:[-36.5,FIRST,3.2],head:[-24.6,HALL,3.2]},
  {id:'w395613733',width:1.7,foot:[-43.3,19.84,33.9],head:[-43.3,FIRST,20.3]},
  {id:'w1146902838',width:1.7,foot:southwest(0,1.6,SW.y),head:southwest(-SW.run,1.6,FIRST)},
  {id:'w675716163',width:3.1,foot:[55.22,19.56,-5.84],head:[42.9,HALL,-.2]}
]
const walks:readonly {id:string,width:number,line:readonly Spot[]}[]=[
  // From the hall into Dixi, and to its lift.
  {id:'w1132594806',width:5,line:[[-38,HALL,8.67],[-46.2,HALL,8.54]]},
  {id:'w395614070',width:2.4,line:[[-41.3,HALL,8.6],[-41.3,HALL,16.1]]},
  // The landing on the first floor.
  {id:'w395613729',width:6.2,line:[[-47.6,FIRST,1.5],[-36.5,FIRST,1.5]]},
  {id:'w395613729',width:5.1,line:[[-45,FIRST,1.4],[-45,FIRST,20.3]]},
  {id:'w460795963',width:6.8,line:[[-43.9,FIRST,1.4],[-43.9,FIRST,-12.2]]},
  {id:'w460795963',width:5.2,line:[southwest(-SW.run-9,0,FIRST),southwest(-SW.run,0,FIRST)]},
  // Ratatie by the buses in the north, and track 1.
  {id:'w460795960',width:5.2,line:[[-45,19.84,33.8],[-45,19.84,36.6]]},
  {id:'w1005574357',width:3.4,line:[[-42.5,19.84,34.9],[-36.5,20.22,35]]},
  {id:'w1005574356',width:2.4,line:[[-41.3,20.22,18.8],[-41.3,20.22,21.4]]},
  {id:'w1005574356',width:2.4,line:[[-41.3,20.22,20.1],[-38.6,20.22,20.1]]},
  {id:'w460795954',width:2.4,line:[[-41.3,20.22,21.4],[-41.3,19.84,25.2]]},
  // Ratatie in the southwest.
  {id:'w460795962',width:5,line:[southwest(-.1,0,SW.y),southwest(6.8,0,19.58)]},
  // Beside platform 6: the lifts, the stair tower and the path to Jokiniemi.
  {id:'w460795953',width:6.2,line:[[11.2,20.19,-1.35],[14.1,20.19,-1.35]]},
  {id:'w460795969',width:3.4,line:[[11.2,20.16,-16.5],[15.6,20.16,-16.5]]},
  {id:'w460795971',width:2.4,line:[[15.5,20.16,-16],[19.4,19.74,-16]]},
  {id:'w460795981',width:2.6,line:[[15.4,20.25,40.6],[19.4,19.84,40.6]]},
  // The bridge goes on over the street to the east.
  {id:'w675716162',width:3.2,line:[[32.94,HALL,-.21],[42.9,HALL,-.2]]},
  {id:'w1106798969',width:3.2,line:[[55.22,19.56,-5.84],[63,19.55,-5.84]]}
]

/** The flights and landings of a tower, from the top down. Every flight has the same slope. */
export function switchback({id,foot,line}:typeof switchbacks[number],height=HALL){
  const parts=line.slice(1).map((b,i)=>({a:line[i],b,turn:line[i][0]!==b[0],flight:i===2||i===4||i===6}))
  const total=parts.reduce((sum,{a,b,flight})=>sum+(flight?Math.abs(b[1]-a[1]):0),0)
  let y=height,heading=0
  const flights:Access[]=[],landings:Access[]=[]
  for(const {a,b,turn,flight} of parts){
    if(turn){
      const s=a[1]+heading*TURN/2,out=Math.sign(b[0]-a[0])*LANE/2
      landings.push({id,width:TURN,steps:0,covered:false,points:[[a[0]-out,y,s],[b[0]+out,y,s]]})
      continue
    }
    heading=Math.sign(b[1]-a[1])
    const low=flight?y-(height-foot)*Math.abs(b[1]-a[1])/total:y
    if(flight)flights.push({id,width:LANE,steps:Math.round((y-low)/.172),covered:false,points:[[b[0],low,b[1]],[a[0],y,a[1]]]})
    else landings.push({id,width:y===height?2.1:LANE,steps:0,covered:false,points:[[a[0],y,a[1]],[b[0],y,b[1]]]})
    y=low
  }
  return {flights,landings}
}

/** The stairs, escalators, lifts and floors between the hall of Tikkurila, its platforms and the streets.
 * `flights` are the three covered pairs of escalators and the paths at their feet. */
export function dixiWays(p:LinePose,flights:readonly Access[],m:StationBatch,glass:Batch,root:Group){
  const at=([r,y,s]:Spot):Point=>xyz(p,r,y-p.y,s)
  const steps:Access[]=[],floors:Access[]=flights.filter(f=>!f.steps)
  for(const {id,width,foot,head} of stairs)
    steps.push({id,width,steps:Math.round((head[1]-foot[1])/.17),covered:false,points:[at(foot),at(head)]})
  for(const {id,width,line} of walks)floors.push({id,width,steps:0,covered:false,points:line.map(at)})
  for(const tower of switchbacks){
    const place=(a:Access):Access=>({...a,points:a.points.map(at)}),part=switchback(tower)
    steps.push(...part.flights.map(place))
    floors.push(...part.landings.map(place))
  }
  const banks=[
    ...flights.filter(f=>f.steps).map(({id,points:[foot,head]})=>({id,foot,head})),
    ...belts.map(({id,foot,head})=>({id,foot:at(foot),head:at(head)}))
  ].map(({id,foot,head})=>({foot,head,belt:moving({id,up:'pair'},foot,head,root)}))
  // A rail stands wherever a floor ends high above the ground.
  const strips:Strip[]=[...steps,...floors,...banks.map(({foot,head})=>({points:[foot,head],width:3.2})),
    ...[...hallLifts,dixiLift].flatMap(({at:[r,s],up:[u,v],foot})=>[HALL,foot].map((y):Strip=>({width:2*SHAFT.side,points:[at([r-2*u,y,s-2*v]),at([r+2*u,y,s+2*v])]})))]
  const on=strips.map(carries)
  const joins=(x:number,z:number,y:number)=>y<21||
    // The landing ends at a wall of the house.
    Math.abs(y-FIRST)<.3&&(z-p.z)*p.tx-(x-p.x)*p.tz< -47.2||on.some(floor=>floor(x,z,y))||
    y>HALL-.3&&Math.abs((x-p.x)*p.tx+(z-p.z)*p.tz)<13.5&&Math.abs((z-p.z)*p.tx-(x-p.x)*p.tz)<39.6
  for(const floor of floors)for(const [a,b] of openSides(floor,joins,floor.points.length===2))railing(a,b,m,glass)
  const decks=[...steps,...floors].map(way=>accessDeck(way,m))
  const lifts=[...hallLifts.map(({id,at:[r,s],foot,up,to}):StationLift=>{
    const [x,,z]=at([r,0,s])
    return {id,center:[x,z],direction:[up[1]*p.tx-up[0]*p.tz,up[1]*p.tz+up[0]*p.tx],levels:[HALL,foot],sameSide:true,
      destinations:['Asemasilta',to==='6'?'Raide 6':'Raiteet '+to]}
  }),(({id,at:[r,s],foot}):StationLift=>{
    const [x,,z]=at([r,0,s])
    return {id,center:[x,z],direction:[-p.tx,-p.tz],levels:[HALL,foot],destinations:['Asemasilta','Raide 1 · Ratatie']}
  })(dixiLift)]
  let clock=0
  return {lifts,
    surface(x:number,z:number,y:number){
      for(const {belt} of banks){
        const hit=belt.surface(x,z,y)
        if(hit)return hit
      }
      for(const deck of decks){
        const hit=deck(x,z,y)
        if(hit)return hit
      }
      return null
    },
    advance(w:Walker,dt:number){
      clock+=dt
      for(const {foot,belt} of banks){
        if(Math.hypot(w.x-foot[0],w.z-foot[2])<60)belt.bank.update(clock)
        belt.ride(w,dt)
      }
    },
    dispose(){for(const {belt} of banks)belt.bank.dispose()}}
}
