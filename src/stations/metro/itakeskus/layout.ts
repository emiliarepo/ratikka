import type {Point} from '../../parts/platforms/frame.js'
import {horizontalFrame} from '../../parts/platforms/projection.js'

export const ITAKESKUS='1000111'
export const railY=5.205,surveyPlatformY=6.255,streetY=10.9
// Existing survey platform is 1.05m over rail; the M300's model floor
// is 1.10m over it. Keep the 5cm reproduction offset explicit.
export const platformY=railY+1.10
export const shoulderY=railY-.56,ceilingY=platformY+3.68
export const tallinnanaukioCover={start:91,end:128.8,north:-6.47,south:20.605}
export const westPlatformEdge=(x:number)=>Math.max(-.93,.56-.14*Math.max(0,x-57))
export type XY=readonly [number,number]
type Label='A'|'B'|'C'|'D'
type Zone='west'|'east'|'mall'
type Island='westbound'|'eastbound'
export const itisYaw=28.5*Math.PI/180
const u=Math.cos(itisYaw),v=-Math.sin(itisYaw)
export const itisWorld=horizontalFrame(7300,-4488,u,v)
/** Where the platforms mirror the hall. */
export const itisMirror={centre:itisWorld([21,platformY,10]),radius:76,tiles:[8,8] as const}
export function itisLocal([x,y,z]:Point):Point{
  const a=x-7300,b=z+4488
  return [a*u+b*v,y,-a*v+b*u]
}
export const doors={
  A:{id:'n663817612',zone:'west',at:[-34.57,5.319],outside:[-34.57,2.05]},
  B:{id:'n663817610',zone:'west',at:[-34.51,14.943],outside:[-34.51,18.19]},
  C:{id:'n664811218',zone:'east',at:[105.059,.959],outside:[108.34,.959]},
  D:{id:'n11947656005',zone:'mall',at:[106.487,20.04],outside:[109.48,20.04]},
} as const satisfies Record<Label,{id:string;zone:Zone;at:XY;outside:XY}>

// Looking down D's bank (toward decreasing local x), positive z is
// the mall on the viewer's left; the exterior glazing is on the right.
export const itisMallSides={mallZ:23.55,glassZ:16.42} as const

// Simplified perimeters in a local track tangent (not game city tiles).
// w15802301: two doors face opposite sides of its transverse vestibule.
// w52084398: C is its own slender roof. D is the Itis connection, not a
// second copy of C; only the glazing around that link is represented.
export const footprints={
  west:[[-67.87,20.17],[-68.04,.88],[-38.82,.649],[-38.78,5.319],
    [-29.57,5.319],[-29.62,.424],[4.325,.152],[4.513,19.905],[-29.74,20.172],
    [-29.79,14.943],[-38.956,14.943],[-38.909,19.948],[-67.87,20.17]],
  east:[[105.05,-2.381],[71.18,-2.255],[71.22,5.052],[105.08,4.924],[105.05,-2.381]],
  mall:[[106.49,itisMallSides.glassZ],[67.42,itisMallSides.glassZ],
    [67.42,itisMallSides.mallZ],[106.49,itisMallSides.mallZ],[106.49,itisMallSides.glassZ]],
} as const satisfies Record<Zone,readonly XY[]>

export interface Bank {
  id:string
  zone:Zone
  deck:Island
  top:number
  bottom:number
  z:number
  half:number
  lanes:1|3
  stairWidth:number
}

// The public way IDs anchor each bank. Fitted combs leave a landing clear of the lift doors.
export const banks={
  westW:{id:'w316314218',zone:'west',deck:'westbound',top:-9.48,bottom:3.08,z:3.97,half:1.55,lanes:1,stairWidth:1.55},
  westE:{id:'w52203599',zone:'west',deck:'eastbound',top:-9.2,bottom:2.82,z:18.85,half:1.11,lanes:1,stairWidth:1.03},
  westReturnW:{id:'w316314223',zone:'west',deck:'westbound',top:-17.73,bottom:-31.54,z:4.36,half:1.44,lanes:1,stairWidth:1.44},
  westReturnE:{id:'w316314224',zone:'west',deck:'eastbound',top:-17.73,bottom:-28.87,z:18.68,half:.84,lanes:1,stairWidth:0},
  eastW:{id:'w52203611',zone:'east',deck:'westbound',top:88.02,bottom:69.84,z:1.72,half:1.55,lanes:1,stairWidth:1.55},
  eastE:{id:'w52203615',zone:'mall',deck:'eastbound',top:82.64,bottom:68.25,z:19.76,half:2.17,lanes:3,stairWidth:0},
} as const satisfies Record<string,Bank>

export function escalatorWidth(f:Bank){
  return 2*f.half-f.stairWidth
}

export function wellStart(f:Bank){
  return f.zone==='east'?73.98:f.zone==='mall'?69.68:Math.min(f.top,f.bottom)
}

export interface Walk {
  door:Label
  deck:Island
  bank:Bank
  path:Point[]
}
export function localWalk(door:Label,deck:Island):Walk|undefined{
  const {at,outside}=doors[door]
  const west=door==='A'||door==='B'
  const f=west?deck==='westbound'?banks.westW:banks.westE:
    door==='C'&&deck==='westbound'?banks.eastW:door==='D'&&deck==='eastbound'?banks.eastE:null
  if(!f)return
  const p=([x,z]:XY,y=streetY):Point=>[x,y,z]
  const sign=Math.sign(f.bottom-f.top),start=f.top-sign*.65
  const lane=f.z+(f.stairWidth?escalatorWidth(f)/2:0)
  const to=west?[[at[0],11.32],[-12.38,11.32],[-12.38,lane]] as const:
    [[start,at[1]]] as const
  // The C/D shared passage beyond the modeled door and isolated partial
  // views do not imply any unsupported connection between those two banks.
  const approach=[p(outside),p(at),...to.map(q=>p(q)),p([start,lane]),p([f.top,lane])]
  const landingX=f.bottom+sign*1.72,landingZ=deck==='westbound'?2.9:19.14
  const path=approach.concat([p([f.bottom,lane],platformY),p([landingX,lane],platformY),
    p([landingX,landingZ],platformY)])
  return {door,deck,bank:f,path}
}

export const lifts=[
  {zone:'west',x:-14.4,z:2.52,deck:1},
  {zone:'west',x:-14.4,z:18.86,deck:0},
  {zone:'east',x:89.5,z:3.98,deck:1},
  {zone:'mall',x:86.6,z:17.5,deck:0},
] as const
export const liftDepth=.86,liftWidth=.84

export function liftOpening({x,z}:typeof lifts[number],side:-1|0|1){
  const sill=side*.2
  return [x-liftDepth+Math.min(sill,0),x+liftDepth+Math.max(sill,0),z-liftWidth,z+liftWidth]
}

export function itisDeckAt(p:Point):0|1|undefined{
  const [x,y,z]=itisLocal(p)
  if(Math.abs(y-platformY)>.041)return
  if(x>=-45.88&&x<=90.55&&z>=-1.2&&z<=7.065)return 1
  if(x>=-46.52&&x<=88.14&&z>=15.99&&z<=20.56)return 0
}

export function itisHallAt(p:Point):Zone|undefined{
  const [x,y,z]=itisLocal(p)
  if(Math.abs(y-streetY)>.18)return
  for(const zone of ['west','east','mall'] as const){
    const edges=footprints[zone]
    let inside=false
    for(let i=1;i<edges.length;i++){
      const [a,b]=edges[i-1],[u,v]=edges[i]
      if((b>z)!==(v>z)&&x<a+(u-a)*(z-b)/(v-b))inside=!inside
    }
    if(inside)return zone
  }
}
