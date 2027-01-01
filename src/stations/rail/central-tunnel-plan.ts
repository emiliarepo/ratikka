import {footprint} from '../parts/access/footprint.js'
import type {LinePose,Point} from '../../render/mesh.js'
import type {Cut} from './ground-cuts.js'

/** The ways beneath the tracks of Helsinki Central, in the metres of the yard: u runs east and v south.
 * Drawing, walking, the light and the tests all read this plan. What is measured and what is estimated stands in docs/commuter-rail.md. */
export type Spot=readonly [u:number,v:number]
/** What the edge after a corner is. An edge without a word is a wall. A window stops people as a wall does. */
export type Side='stairs'|'lift'|'way'|'mouth'|'window'
type Corner=readonly [u:number,v:number,side?:Side]
export type Finish='tiles'|'stone'
export interface Room {
  id:string,finish:Finish
  outline:readonly Corner[]
  /** Where the floor and the ceiling lie along the room. */
  floor:(u:number)=>number,ceiling:(u:number)=>number
}

const c=Math.cos(.052),s=Math.sin(.052)
export const yardPose={x:-200,y:0,z:-100,tx:-s,tz:-c} as const satisfies LinePose
export const inCity=(u:number,v:number,h:number):Point=>[-200+c*u+s*v,h,-100-s*u+c*v]
export const inYard=(x:number,z:number):Spot=>[(x+200)*c-(z+100)*s,(x+200)*s+(z+100)*c]

/** The height of both tunnels, and of the ceiling with the slats in the older one. */
export const FLOOR=.1,LOW=2.7
export const DECK=4.1
/** Above this lie the beds of the tracks. */
export const BED=3.14
/** Half a person. */
const BODY=.24

type Row=readonly (readonly [number,number])[]
/** A line through these points, straight between them. */
export function along(points:Row,u:number){
  let i=1
  while(i<points.length-1&&points[i][0]<u)i++
  const [a,p]=points[i-1],[b,q]=points[i]
  return p+(q-p)*Math.max(0,Math.min(1,(u-a)/(b-a)))
}
/** A smooth line through these points that never swings past them. */
function smooth(points:Row){
  const h=points.slice(1).map((p,i)=>p[0]-points[i][0]),d=points.slice(1).map((p,i)=>(p[1]-points[i][1])/h[i])
  const m=points.map((_,i)=>{
    if(!i)return d[0]
    if(i===points.length-1)return d[i-1]
    return d[i-1]*d[i]<=0?0:3*(h[i-1]+h[i])/((2*h[i]+h[i-1])/d[i-1]+(h[i]+2*h[i-1])/d[i])
  })
  return (u:number)=>{
    let i=0
    while(i<h.length-1&&points[i+1][0]<u)i++
    const t=Math.max(0,Math.min(1,(u-points[i][0])/h[i])),q=t*t,r=q*t
    return (2*r-3*q+1)*points[i][1]+(r-2*q+t)*h[i]*m[i]+(3*q-2*r)*points[i+1][1]+(r-q)*h[i]*m[i+1]
  }
}

/** The mouths of the tunnel for bicycles, square to the yard. */
export const WEST=-148,EAST=16
const north=smooth([[-148,-256.8],[-65.6,-267.8],[-55.9,-269.5],[-49.4,-270.3],[-40.8,-270.5],[-34.1,-270.2],[-29.6,-269.3],
  [-24.8,-268.1],[-18.2,-265.8],[1.6,-260.4],[16,-257]])
/** The edge between the bicycles and the people on foot. */
export const kerb=smooth([[-177,-248.6],[-164,-249.8],[-148,-252],[-88.7,-259.5],[-55.4,-265.6],[-49.7,-266.4],[-39.3,-266.7],[-33,-265.9],
  [-23.8,-263.6],[-17.4,-261.4],[-1.4,-257.5],[16,-254],[49,-251.4]])
const south=smooth([[-148,-248.3],[-89.8,-255],[-83.1,-255.9],[-65,-259.4],[-55.4,-261.5],[-50,-262.1],[-45,-262.7],[-40,-262.7],
  [-34,-262.4],[-28.9,-261.5],[-24,-260],[-13.9,-256.8],[8.1,-249.45],[14,-249.95]])
/** The bicycle garage behind the glass of the south wall: its windows from west to east, its far wall, and the sill and the head of the glass above the floor. */
export const garage={from:-142.5,to:-97,back:-240.2,sill:.95,head:2.4} as const
export const garageFront=south
/** The opening to the older tunnel. */
const link=[-89.8,-83.1] as const

const steps=(from:number,to:number,size:number)=>{
  const n=Math.max(1,Math.round(Math.abs(to-from)/size))
  return Array.from({length:n+1},(_,i)=>from+(to-from)*i/n)
}
const kaisaFloor=(u:number)=>along([[-177,3.3],[WEST,.55],[-138,FLOOR],[EAST,FLOOR],[49,1.95]],u)
const kaisaCeiling=(u:number)=>along([[-147,3.45],[-140.5,3.02]],u)
const level=()=>FLOOR,low=()=>LOW

/** A stair from a tunnel to a platform or a street: its foot, its head, and its width. */
export interface Flight {id:string,foot:Spot,head:Spot,width:number,to:'platform'|'street'|'hall',tracks?:string,name:readonly [string,string]}
const platforms=['Raiteet','Spår'] as const
export const flights:readonly Flight[]=[
  {id:'w16960360',foot:[-31.1,-249],head:[-31.1,-261.9],width:2,to:'platform',tracks:'5–6',name:platforms},
  {id:'w16960321',foot:[-49.17,-247],head:[-49.17,-262.1],width:2,to:'platform',tracks:'7–8',name:platforms},
  {id:'w1176578922',foot:[-65.18,-242.1],head:[-65.18,-253.3],width:2,to:'platform',tracks:'9–10',name:platforms},
  {id:'w470004897',foot:[-11.6,-241.7],head:[-3.4,-241.7],width:2.4,to:'street',name:['Kaisaniemi','Kajsaniemi']},
  {id:'w1148057158',foot:[-90,-195.55],head:[-101.8,-195.55],width:4,to:'street',name:['Elielinaukio','Elielplatsen']},
  // Into the west wing: steps, and beside them a moving stair that runs up.
  {id:'w470004885',foot:[-95.05,-181.5],head:[-95.05,-169.6],width:4.3,to:'hall',name:['Rautatieasema','Järnvägsstationen']}
]
/** In the opening of the west wing: the middle and the width of the steps, and the middle of the moving stair. */
export const wing={steps:-95.95,wide:2.4,belt:-93.86} as const
/** Risers of thirteen centimetres. */
export const RISERS=30
/** The paving beside the west ramp. */
const SQUARE=4.01
/** Steps from the ramp to that paving (w1270004819): their middle, foot and head, and their width. */
export const rampSteps={u:-164.8,foot:-245.05,head:-240.85,width:2} as const
export interface Shaft {at:Spot,tracks?:string,name:readonly [string,string],
  /** Its landings, where they are not the platform and the tunnel. */
  levels?:readonly [top:number,bottom:number]}
export const shafts:readonly Shaft[]=[
  {at:[-31.1,-241.1],tracks:'5–6',name:platforms},{at:[-47.1,-237.7],tracks:'7–8',name:platforms},
  {at:[-62.9,-234.6],tracks:'9–10',name:platforms},{at:[-95,-185],name:['Elielinaukio','Elielplatsen']},
  // Beside the west ramp, up to the square and the end of platform 19.
  {at:[-150.25,-246.5],name:['Raide 19','Spår 19'],levels:[SQUARE,.76]}
]
export interface Box {l:number,r:number,n:number,b:number}
/** The openings in the platforms and the streets above. */
export const wells:readonly (Box&{flight?:Flight})[]=[
  ...flights.map(flight=>{
    const {foot:[u,v],head:[p,q],width}=flight,across=u===p?0:width/2,over=u===p?width/2:0
    return {l:Math.min(u,p)-over,r:Math.max(u,p)+over,n:Math.min(v,q)-across,b:Math.max(v,q)+across,flight}
  }),
  ...shafts.map(({at:[u,v]})=>({l:u-1,r:u+1,n:v-1.24,b:v+1.24}))
]

const mouthSouth=-246.3
/** The bend, where the pavers and the slats turn. */
export const BEND:readonly [Spot,Spot]=[[-66.6,-239.7],[-64.1,-235.4]]
export const rooms:readonly Room[]=[
  {id:'w16759161-east',finish:'tiles',floor:level,ceiling:low,outline:[
    [EAST,mouthSouth],[-11.6,-244.1],[-11.6,-242.9,'stairs'],[-11.6,-240.5],[-17,-240.5],[-17,-244.3],[-24.5,-244.5],
    [-30.1,-244.5],[-30.1,-242.34,'lift'],[-32.1,-242.34],[-32.1,-244.45],[-34.4,-244.3],[-39.5,-243.9],[-44.5,-242.9],
    [-46.1,-242.5],[-46.1,-238.94,'lift'],[-48.1,-238.94],[-48.1,-242],[-54.6,-240.5],[-58.9,-238.7],
    [-61.9,-237.35],[-61.9,-235.84,'lift'],[-63.9,-235.84],[...BEND[1],'way'],BEND[0],
    [-66.18,-239.92],[-66.18,-242.1,'stairs'],[-64.18,-242.1],[-64.18,-240.95],[-63,-241.5],[-59,-243.1],[-55.6,-244.4],[-52.2,-245.7],
    [-50.17,-246.23],[-50.17,-247,'stairs'],[-48.17,-247],[-48.17,-246.75],[-46.2,-247.1],[-38.9,-248.3],
    [-32.1,-249,'stairs'],[-30.1,-249],[-23.2,-249.2],[-10.5,-249.5],[8.1,-249.2],[14,-249.8],[EAST,-249.88,'mouth']]},
  {id:'w16759161-west',finish:'tiles',floor:level,ceiling:low,outline:[
    BEND[1],[-66.5,-233.7],[-68,-231.7],[-70.6,-227.6],[-73.1,-222.5],[-87.8,-188.1],[-89.4,-184.3],[-89.4,-181.5],
    [-92.9,-181.5,'stairs'],[-97.2,-181.5],[-97.2,-183.55],[-93.88,-183.55],[-93.88,-186.24,'lift'],[-96,-186.24],
    [-97.3,-186.24],[-97.3,-193.55],[-90,-193.55,'stairs'],[-90,-197.55],[-90,-201.5],[-88.4,-201.5],[-80.2,-219.7],[-76.1,-229.1],
    [-73.6,-232.9],[-72.2,-234.4,'way'],[-69.9,-237],[...BEND[0],'way']]},
  {id:'w1148057152',finish:'tiles',floor:level,ceiling:low,outline:[
    [-83.1,-255.9],[-83.3,-247.1],[-80.7,-245.3],[-69.9,-237,'way'],[-72.2,-234.4],[-82.8,-242.8],[-86.3,-245.4],[-86.3,-251.2],
    [-89.8,-255,'way']]},
  {id:'w753384651',finish:'stone',floor:kaisaFloor,ceiling:kaisaCeiling,outline:[
    ...steps(WEST,link[0],2).map((u):Corner=>u===link[0]?[u,south(u),'way']:u>garage.from&&u<garage.to?[u,south(u),'window']:[u,south(u)]),
    ...steps(link[1],14,2).map((u):Corner=>[u,south(u)]),[EAST,-249.92,'mouth'],
    ...steps(EAST,WEST,2).map((u):Corner=>u===WEST?[u,north(u),'mouth']:[u,north(u)])]}
]
/** The two ramps under the open sky, and the tops of their walls. */
export const ramps:readonly (Room&{coping:(u:number)=>number})[]=[
  {id:'kaisaniemi',finish:'stone',floor:kaisaFloor,ceiling:()=>99,coping:u=>along([[EAST,4.2],[20,3.8],[25,3.3],[28,3.1],[32,2.75],[37,2.5],[49,2.45]],u),
    outline:[[EAST,-257],[18.1,-257],[21.8,-257.4],[30.9,-255.6],[49,-254.2,'way'],[49,-243.7],[21.8,-243.4],[17.6,-244.9],[EAST,mouthSouth,'mouth']]},
  {id:'eliel',finish:'stone',floor:kaisaFloor,ceiling:()=>99,coping:u=>along([[-177,3.75],[-160,3.85],[WEST,4.2]],u),
    outline:[[WEST,-248.3],[-149.19,-248.05],[-149.19,-247.74,'lift'],[-151.31,-247.74],[-152.7,-247.3],[-162.1,-245.3],[-163.8,-245.14,'stairs'],[-165.8,-244.95],[-177,-243.9,'way'],[-177,-252.8],[-164.6,-253.8],[-150.6,-256.2],[WEST,-256.8,'mouth']]}
]

/** The ground above both tunnels opens here, even before the station is built. */
export const centralCuts:readonly Cut[]=[
  ...wells.map(({l,r,n,b}):Cut=>({p:yardPose,s:[-b,-n],r:[l,r]})),
  ...ramps.map(({outline}):Cut=>{
    const u=outline.map(p=>p[0]),v=outline.map(p=>p[1])
    return {p:yardPose,s:[-Math.max(...v)-.35,-Math.min(...v)+.35],r:[Math.min(...u),Math.max(...u)]}
  }),
  {p:yardPose,s:[-rampSteps.head,-rampSteps.foot],r:[rampSteps.u-rampSteps.width/2-.1,rampSteps.u+rampSteps.width/2+.1]}
]

/** The walls of a room: where each runs, which way it faces, and how far along the room it starts. */
export function* walls({outline}:Room){
  const area=outline.reduce((sum,[a,b],i)=>{const [p,q]=outline[(i+1)%outline.length];return sum+a*q-p*b},0)
  let run=0
  for(const [i,a] of outline.entries()){
    const b=outline[(i+1)%outline.length],length=Math.hypot(b[0]-a[0],b[1]-a[1])
    if(!length)continue
    const du=(b[0]-a[0])/length,dv=(b[1]-a[1])/length,side=Math.sign(area)
    yield {a,b,length,du,dv,nu:-dv*side,nv:du*side,run,side:a[2]}
    run+=length
  }
}

/** Lit posters in frames on the walls, near these places. */
export const posters=[['w16759161-east',2,-245.2],['w16759161-east',5.2,-245.2],['w16759161-east',-3,-249.4],['w16759161-east',-6.2,-249.4],['w16759161-east',-19.4,-244.4],
  ['w16759161-east',-21.6,-244.4],['w16759161-east',-26,-249.1],['w16759161-east',-36.5,-248.5],['w16759161-east',-52,-241],['w16759161-west',-75.6,-216.6],['w16759161-west',-76.9,-213.6],
  ['w16759161-west',-79.2,-208.2],['w16759161-west',-81.9,-216],['w16759161-west',-83.2,-213.2],['w16759161-west',-84.4,-210.4]] as const
/** The nearest wall to a place: the spot on it, the way it looks, and the wall left to both sides. */
export function nearestWall(room:Room,u:number,v:number){
  let best:{at:Spot,nu:number,nv:number,away:number,free:number}|undefined
  for(const {a,length,du,dv,nu,nv,side} of walls(room)){
    if(side)continue
    const t=Math.max(0,Math.min(length,(u-a[0])*du+(v-a[1])*dv)),p=a[0]+du*t,q=a[1]+dv*t,away=Math.hypot(u-p,v-q)
    if(!best||away<best.away)best={at:[p,q],nu,nv,away,free:Math.min(t,length-t)}
  }
  if(!best)throw Error('A tunnel without walls')
  return best
}

const beside=(u:number,v:number,[a,b]:Corner,[p,q]:Corner)=>{
  const du=p-a,dv=q-b,t=Math.max(0,Math.min(1,((u-a)*du+(v-b)*dv)/(du*du+dv*dv||1)))
  return Math.hypot(u-a-t*du,v-b-t*dv)
}
export function within(outline:readonly Corner[],u:number,v:number){
  let inside=false
  for(let i=0,j=outline.length-1;i<outline.length;j=i++){
    const [a,b]=outline[i],[p,q]=outline[j]
    if((b>v)!==(q>v)&&u<(p-a)*(v-b)/(q-b)+a)inside=!inside
  }
  return inside
}
/** How far the nearest wall of a room is. */
export const wallAway=({outline}:Room,u:number,v:number)=>
  outline.reduce((near,a,i)=>a[2]&&a[2]!=='window'?near:Math.min(near,beside(u,v,a,outline[(i+1)%outline.length])),Infinity)
const all=[...rooms,...ramps]
/** The room of the tunnels at a place on the map, whatever the height. */
export const roomAt=(u:number,v:number)=>all.find(r=>within(r.outline,u,v))
/** Where a person can stand, with the height of the floor. */
export function tunnelFloor(u:number,v:number){
  const room=roomAt(u,v)
  if(!room||wallAway(room,u,v)<BODY)return
  return {y:room.floor(u),room}
}
export const openingAt=(u:number,v:number)=>wells.some(({l,r,n,b})=>u>=l&&u<=r&&v>=n&&v<=b)
/** Whether somebody at this height is in the tunnels and not on the platforms above them. */
export function underTracks(x:number,z:number,y:number){
  if(y>3)return false
  const [u,v]=inYard(x,z)
  return rooms.some(r=>within(r.outline,u,v))
}
/** Boxes that cover the tunnels, for rain that must stay outside. */
export const dryTunnels=[{u0:WEST,u1:-90,v0:-268,v1:-247,top:BED},{u0:-90,u1:-3,v0:-271,v1:-237,top:BED},
  {u0:-3,u1:EAST,v0:-261,v1:-245,top:BED},{u0:-98,u1:-64,v0:-237,v1:-181.5,top:BED}] as const

/** The sea lies under the city and higher than these floors. */
export function tunnelSea(){
  const rim=(l:number,r:number,n:number,b:number):Spot[]=>[[l,n],[r,n],[r,b],[l,b]].map(([u,v])=>{const [x,,z]=inCity(u,v,0);return [x,z]})
  return footprint([rim(WEST-3,22,-271.5,-234),rim(-103,-64,-236,-168)],-1,1).water()
}
