import type {Point} from '../../parts/platforms/frame.js'
import {threeLanes,twoLanes,type Flight} from '../../parts/hall/flights.js'

// Design levels only. u points out of each end, w towards the lift passage.
export const platform=-13.5,hall=13.2,square=22.37,solmutori=20
export const rise=hall-platform,run=rise*Math.sqrt(3)+2*.55+1.05
export const foot=3.5,head=foot+run,centre=-2,roof=4.19
export const cars=[1.9,4.1],depth=1.15
export const liftBank={cars,depth,hall,platform,width:1.04,door:.75,travel:13,
  station:'Espoonlahti',destination:'Lippulaiva'}
export const transfer={u:68,w:-28.8}
export const opening={left:-5.2,right:4.8,height:roof}
type Corner=[number,number]
export type Letter='A'|'B'|'C'|'D'|'E'
export interface StreetFit {
  entrance:string
  point:Point
  outward:number
  halfWidth:number
  clearApron:number
  pavementY?:number
}

export function endPlan(west:boolean,near:Corner,far:Corner,plan:(x:number,z:number)=>Corner,
  world:(u:number,y:number,w:number)=>Point,fits:readonly StreetFit[]){
  function door(label:Letter,entrance:string,streetName:string,x:number,y:number,z:number,du:number,dw:number,landing=36){
    const [u,w]=plan(x,z),halfWidth=1.5
    const at=(d:number,v=0):Corner=>[u+du*d-dw*v,w+dw*d+du*v]
    const [a,,b]=world(u+du,y,w+dw)
    const outward=Math.atan2(a-x,z-b)
    const fit=fits.find(f=>f.entrance===entrance&&Math.hypot(f.point[0]-x,f.point[2]-z)<.12&&
      Math.abs(f.point[1]-y)<.1&&Math.cos(f.outward-outward)>.995&&
      (f.pavementY===undefined||Math.abs(f.pavementY-y)<1.5)&&Number.isFinite(f.halfWidth)&&f.halfWidth>=halfWidth&&Number.isFinite(f.clearApron)&&f.clearApron>=3)
    const local=(i:number,j:number):Corner=>[(i-u)*du+(j-w)*dw,(j-w)*du-(i-u)*dw]
    const height=(d:number)=>y+((fit?.pavementY??y)-y)*Math.max(0,d)/3
    const slope=(v:number)=>hall+(y-hall)*(v-landing)/(w-landing)
    return {label,entrance,streetName,u,w,y,at,local,open:!!fit,height,slope,halfWidth,outward,point:world(u,y,w)}
  }
  const low=west?door('D','n9610710880','Espoonlahdenkatu',-16195.54,12.27,2123.469,0,1):
    door('B','n9610710878','Espoonlahdenkatu',-16078.275,12.87,2250.828,0,1)
  const du=.465,dw=-Math.sqrt(1-du*du)
  const high=west?door('C','n9620280839','Espoonlahdentori',-16299.807,square,2172.881,du,dw):
    door('A','n9620280842','Solmutori',-16087.213,solmutori,2339.537,0,-1)
  // The return to E crosses the street and rear walls of the tower above Lippulaiva.
  // Leave the hall wall intact unless both the mall and tower can be opened.
  const returnW=47.28
  const terminal=west?door('E','n10595932733','Espoonlahdenkatu',-16218.897,12.86,2095.749,0,1,returnW):undefined
  const exit=terminal?.open?terminal:undefined
  const doors=exit?[low,high,exit]:[low,high]
  const lift=west?31.9:29.5
  const lower=lift-depth,upper=lift+depth
  // C's bank keeps its mapped run but stands 1.75 m further inside the mall's narrow arm.
  const bank=west?{u:80.8+1.75*dw,w:-39.4-1.75*du,du,dw,lanes:3,run:18.1}:{u:86.55,w:6,du:1,dw:0,lanes:2,run:14.9}
  const half=bank.lanes*.9
  function lane(d:number,v:number):Corner{
    return [bank.u+bank.du*d-bank.dw*v,bank.w+bank.dw*d+bank.du*v]
  }
  const [bankU,bankW]=lane(-bank.run,0)
  const flights:Flight[]=[
    {u:foot,v:centre,low:platform,run,rise,up:[1,0],lanes:threeLanes,tread:.4},
    {u:bankU,v:bankW,low:hall,run:bank.run,rise:high.y-hall,up:[bank.du,bank.dw],lanes:west?threeLanes:twoLanes,tread:.4},
  ]
  const junction=west?47.5:35.6
  const elbow:Corner=[53,5.2]
  // The mall passage leaves the slanted side of the corridor to B or D.
  const branch=(w:number):Corner=>[elbow[0]+(junction-2.6-elbow[0])*(w-5.2)/30.8,w]
  const foots:[Corner,Corner]=[lane(-bank.run,-half),lane(-bank.run,half)]
  const change:Corner=west?[66.85,-27.65]:[82.85,8.85]
  const mains:Corner=[upper,5.2],mouth:Corner=[head,.8],turn:Corner=[junction+2.6,36]
  // Level 0 ways 1046553717 and 1136665208. Turn at the junction before bay 1.
  const branchE=exit?{door:exit,left:[exit.u+2.5,returnW] as Corner,right:[exit.u-2.5,returnW] as Corner,
    guide:[[47.5+8.5*2/29,34],[51,34],[69.17,41.62],[83.11,44.78],[exit.u,returnW]] as Corner[]}:undefined
  const returns:Corner[]=branchE?[[51.26,32],[69.17,39.12],[83.11,42.28],
    [branchE.left[0],42.7],branchE.left,branchE.right,[69.17,44.12]]:[]
  const hallPlan:Corner[]=[[upper,.8],mouth,[head,-4.8],
    ...west?[[54,-4.8],[58,-13],[65,-27.65],change,[69.15,-27.65],...foots,[59,-4.8],[59,5.2]] satisfies Corner[]:
      [[59,-4.8],[59,3],...foots,[71.65,8.85],change,[82.85,11.15],[58,11.15]] satisfies Corner[],
    ...returns,turn,[junction-2.6,36],branch(far[1]),far,near,branch(near[1]),elbow,mains]
  const top:Corner[]=west?
    [[66.85,-29.95],high.at(-19.5,-7.4),high.at(-14.6,-5.6),high.at(-4,-5.6),high.at(-4,-2.5),high.at(0,-2.5),high.at(0,2.5),
     high.at(-4,2.5),high.at(-4,2.7),lane(0,half),lane(0,-half),[69.15,-29.95]]:
    [lane(0,-half),[91,4],high.at(-4,-2.5),high.at(0,-2.5),high.at(0,2.5),
     high.at(-4,2.5),[98,11.15],[85.15,11.15],[85.15,8.85],lane(0,half)]
  function deck(y:number,plan:Corner[],passages:number[],lifts:number[],height?:(w:number)=>number){
    return {y,plan,open:[...passages,...lifts],lifts,height}
  }
  const approach=(d:typeof low,left:Corner,right:Corner)=>
    deck(d.y,[left,d.at(0,-2.5),d.at(0,2.5),right],[1,3],[],d.slope)
  const floors=[
    deck(platform,[[0,-4.8],[foot,-4.8],[foot,.8],[lower,.8],[lower,5.2],[0,5.2]],[1,5],[3]),
    deck(hall,hallPlan,[mouth,foots[0],turn,far,...branchE?[branchE.left]:[]].map(p=>hallPlan.indexOf(p)),[change,mains].map(p=>hallPlan.indexOf(p))),
    deck(high.y,top,west?[5,9]:[3,9],[west?11:7]),
    approach(low,turn,[junction-2.6,36]),
    ...branchE?[approach(branchE.door,branchE.left,branchE.right)]:[],
  ]
  return {lift,floors,flights,low,high,doors,branchE,bank,lane,junction,change:(west?[transfer.u,transfer.w]:[84,10]) as Corner,passage:[near,far] as const}
}
export type EndPlan=ReturnType<typeof endPlan>

// Door-normal distance and offset at C. The packed mall ends its narrow arm here at one low roof height.
// KUVIO's August 2022 view 025 shows a taller Corten frame around a glazed front.
export const pavilion={outline:[[0,-6.05],[-14.3,-6.05],[-15.2,-7.9],[-24.7,-7.9],[-24.7,5.06],[0,5.06]] as Corner[],
  foot:-2.2,glass:5.5,top:6.45,brow:1.3}

// Door-normal distance and distance southeast along Lippulaiva, in metres.
// OSM 1233502864 and 1046825677. The open end meets Merenkulkijanpolku.
// Espoo 6793/016 shows +20.2 on the upper walk, +17.8 below the steps.
// Retain the estimated +20 sill and meet the V3 path at +18.4.
export const plaza=[
  {y:solmutori,plan:[[0,-10.4],[3.8,-10.4],[3.8,-29],[17.7,-29],[17.7,-25.5],[15.8,-24],
    [9.4,-9],[8.4,-6],[10,-5],[9.7,0],[11.5,4],[17.5,4],[15.5,9.8],[13,13],
    [12.5,17],[0,17],[0,6.4]] as Corner[],open:[0,1,10,16],height:(_v:number)=>solmutori},
  {y:solmutori,plan:[[11.5,4],[16,0],[20.5,-11],[23,-14],[28,-14],[24,-8],[20,3],[17.5,4]] as Corner[],
    open:[3,7],height:(v:number)=>solmutori-(4-v)*1.6/18},
]

export const piers:Corner[]=[[6,-24],[14,-26],[6,-13],[6,-3],[6,6],[10,14]]

// Shop windows stand outside the walked outline. Widen their walls, never a doorway or lift opening.
export function cutOutline({plan,open}:{plan:Corner[];open:number[]},reach:number):Corner[]{
  const winding=Math.sign(plan.reduce((sum,[u,w],i)=>{
    const [a,b]=plan[(i+1)%plan.length]
    return sum+u*b-a*w
  },0))
  const edge=(i:number)=>{
    const n=plan.length,[u,w]=plan[(i+n)%n],[a,b]=plan[(i+1)%n],length=Math.hypot(a-u,b-w)
    const x=winding*(b-w)/length,z=-winding*(a-u)/length
    return {x,z,offset:u*x+w*z+(open.includes((i+n)%n)?0:reach)}
  }
  return plan.map(([u,w],i)=>{
    const a=edge(i-1),b=edge(i),det=a.x*b.z-a.z*b.x
    if(Math.abs(det)<.2){
      const out=a.offset-a.x*u-a.z*w
      return [u+a.x*out,w+a.z*out]
    }
    return [(a.offset*b.z-b.offset*a.z)/det,(a.x*b.offset-b.x*a.offset)/det]
  })
}
