import {bodySections,clamp} from '../../core/route.js'
import {createSaloon} from '../saloon/index.js'

/** A window opening, measured from the middle of the train. */
export interface Window {at:number,width:number}
interface Plan {
  /** Cab cars include the nose and coupler. */
  lengths:readonly number[]
  /** Door centres from the middle of the train. Every door is 1.3 m clear. */
  doorCentres:readonly number[]
  /** Distances from the middle of the train to the first riser, and the way it climbs outwards. */
  stairs:readonly {at:number,up:number}[]
  seats:readonly {x:number,z:number,facing:number}[]
  lane:number
  bounds:(z:number)=>readonly [number,number]
  /** Fleet numbers run from 1. */
  units:number
  /** From the coupler to the wall behind the driver. */
  cabDepth:number
  /** How far the driver's desk stands behind the place it has in the Sm5. */
  deskBack:number
  /** How far the accessible toilet, in the first car of the second half, is from its place in the Sm5. */
  wc?:number
  /** Spacing of evenly spread windows, or every window. */
  windows:number|readonly Window[]
}

export const tread=.295,rise=.52/3

/** Everything about the inside of a train type that walking, sitting, drawing and the camera share. */
export function trainInterior(plan:Plan){
  const {lengths,doorCentres,stairs,units}=plan,half=lengths.reduce((sum,n)=>sum+n,0)/2
  const joints:number[]=[]
  let end=-half
  for(const length of lengths.slice(0,-1))joints.push(end+=length)
  // Round away the sums, so that shared faces keep the same coordinates.
  for(let i=0;i<joints.length;i++)joints[i]=Math.round(joints[i]*1000)/1000
  const centres=lengths.map((length,i)=>Math.round(((i?joints[i-1]:-half)+length/2)*1000)/1000)
  const sectionAt=(z:number)=>{
    const i=joints.findIndex(at=>z<at)
    return i<0?joints.length:i
  }
  const floorAt=(z:number)=>{
    const d=Math.abs(z)
    const {at,up}=stairs.reduce((a,b)=>Math.abs(a.at-d)<Math.abs(b.at-d)?a:b)
    return .6+rise*clamp((d-at)*up/tread,0,3)
  }
  const doors=doorCentres.flatMap(z=>[-1,1].map(side=>({section:sectionAt(z),z,side,width:1.3})))
  const seats=plan.seats.map(({x,z,facing})=>({x,z,section:sectionAt(z),facing}))
  const unit=(number:number)=>number>=1&&number<=units?number:1+Math.abs(number-638)%units
  const saloon=createSaloon({
    lengths,centres,doors,seats,opening:d=>[d.z-.48,d.z+.48] as const,halfWidth:1.6,joint:0,
    reach:[plan.cabDepth-half+.71,half-plan.cabDepth-.71],lane:plan.lane,sill:.55,
    bounds:(z,x)=>x&&doorCentres.some(at=>Math.abs(at-z)<=.48)?[-1.27,1.27]:plan.bounds(z),
    sections:(route,s,flip)=>bodySections(route,s,lengths,flip),
    floorAt:p=>floorAt(p.z),eyeHeight:p=>floorAt(p.z)+1.62,cushion:s=>floorAt(s.z)+.57,
    pick:{angle:.24,reaches:(x,z)=>Math.hypot(x,z)<=1.75},
    // The reach covers platform edges that curve up to 2 m away from the track.
    desk:{z:half-5.35-(plan.cabDepth-3.89),x:.4},entry:{reach:2.15,through:1.2,aside:.8,pitch:-.12},
  })
  return {...plan,half,joints,centres,doors,seats,sectionAt,floorAt,unit,saloon}
}
export type TrainInterior=ReturnType<typeof trainInterior>

const bank=(rows:readonly {z:number,facing:number}[],places:(z:number)=>readonly number[])=>
  rows.flatMap(({z,facing})=>places(z).map(x=>({x,z,facing})))

// The three-seat bank leaves the through aisle to the right of centre.
export const lane=.215
const rows=[-32.82,-31.62,-30.97,-29.77,-25.94,-24.74,-24.09,-22.89,-22.24,-21.04,
  -19.28,-18.08,-17.02,-15.82,-10.97,-9.77,-9.17,-7.97,-7.37,-6.17,-1.55,-.35,
  .35,1.55,6.27,7.47,8.07,9.27,9.87,11.07,15.82,17.02,18.08,19.28,
  21.04,22.24,22.89,24.09,24.74,25.94,29.77,30.97,31.62,32.82]
export const sm5Interior=trainInterior({
  lengths:[20.05,17.55,17.55,20.05],
  doorCentres:[-27.55,-12.45,-4.95,4.95,12.45,27.55],
  // The low vestibules remain level across the full width of every door.
  stairs:[{at:2.55,up:-1},{at:14.48,up:1},{at:20.62,up:-1},{at:28.85,up:1}],
  seats:bank(rows.map((z,i)=>({z,facing:i%2?1:-1})),z=>z>5&&z<12?[.745,1.195]:[-1.195,-.745,-.295,.745,1.195]),
  lane,bounds:()=>[lane-.105,lane+.105],units:81,cabDepth:3.89,deskBack:0,wc:0,windows:1.64,
})
export const {lengths,centres,doorCentres,doors,seats,sectionAt,floorAt,unit,saloon:sm5}=sm5Interior

// Window centres of the left half, read off the side elevation. The right half turns them round.
const half7=[-47.02,-45.13,-40.39,-38.59,-36.8,-32.69,-30.87,-29.09,-27.3,
  -24.15,-22.37,-20.57,-18.78,-14.67,-12.87,-11.07,-6.96,-5.15,-3.37,-1.57]
// Two pairs of seats meet at every window, except where a stair, a door or a pram needs the room.
const pairs=half7.flatMap(at=>[{z:at-.6,facing:-1},{z:at+.6,facing:1}])
  .filter(({z})=>![-33.29,-32.09,-31.47,-19.97,-19.38,-18.18,-7.56,-6.36,-5.75].some(gone=>Math.abs(gone-z)<.01))
const wc7=[10.4,15.2]
export const sm7Interior=trainInterior({
  lengths:[27.46,25.74,25.74,27.46],
  doorCentres:[-42.56,-34.61,-16.83,-8.91,8.91,16.83,34.61,42.56],
  stairs:[{at:6.25,up:-1},{at:19.48,up:1},{at:32.02,up:-1},{at:43.56,up:1}],
  seats:bank([...pairs,...pairs.map(({z,facing})=>({z:-z,facing:-facing})).reverse()],
    z=>z>wc7[0]&&z<wc7[1]?[.7,1.16]:[-1.16,-.7,.7,1.16]),
  lane:.1,bounds:z=>z>wc7[0]&&z<wc7[1]?[.12,.22]:[-.2,.2],units:41,cabDepth:4.9,deskBack:.15,wc:3.96,
  windows:[...half7,...half7.map(at=>-at).reverse()].map(at=>({at,width:1.31})),
})

// Each car has the same distance from its middle to both doors. Its floor is low between the bogies.
const middle4=13.6,rows4=[-9.5,-8.3,-7.65,-6.45,-3.125,-1.975,-1.425,-.275,.275,1.425,1.975,3.125,6.45,7.65,8.3,9.5]
  .map((d,i)=>({z:middle4+d,facing:i%2?1:-1}))
// One more bay at the inner end, where the wall has no window.
rows4.unshift({z:2.25,facing:-1},{z:3.45,facing:1})
const windows4=[4.1,5.35,6.6,11.05,12.75,14.45,16.15,20.6,21.85,23.1].map(at=>({at,width:at>9&&at<18?1.26:.98}))
for(const at of [8.05,19.15])windows4.push({at,width:.46})
windows4.sort((a,b)=>a.at-b.at)
const wc4=[11.9,17.2]
export const sm4Interior=trainInterior({
  lengths:[27.185,27.185],
  doorCentres:[-18,-9.2,9.2,18],
  stairs:[{at:8.2,up:-1},{at:19,up:1}],
  seats:bank([...rows4.map(({z,facing})=>({z:-z,facing:-facing})).reverse(),...rows4],
    z=>z>wc4[0]&&z<wc4[1]?[.745,1.195]:[-1.195,-.745,-.295,.745,1.195]),
  lane,bounds:()=>[lane-.105,lane+.105],units:30,cabDepth:3.3,deskBack:0,wc:5.55,
  windows:[...windows4.map(({at,width})=>({at:-at,width})).reverse(),...windows4],
})

// Every door has steps of its own, and the floor is high everywhere else. The windows of the right half, from the joint.
const doors2=[8.35,17.3],step2=.82
const rows2=[1,2.2,2.85,4.05,4.7,5.9,10.3,11.45,12,13.15,13.7,14.85,19.3,20.45,21,22.15,22.7].map((z,i)=>({z,facing:i%2?1:-1}))
const windows2=[[1.5,.5],[3.1,1.3],[4.7,1.35],[6.25,1.05],[10.45,1.07],[12,1.33],[13.65,1.3],[15.2,1.05],[20,1.25],[21.5,1.25],[23,1.35]]
  .map(([at,width])=>({at,width}))
export const sm2Interior=trainInterior({
  lengths:[26.625,26.625],
  doorCentres:[...doors2.map(z=>-z).reverse(),...doors2],
  stairs:doors2.flatMap(z=>[{at:z-step2,up:-1},{at:z+step2,up:1}]),
  seats:bank([...rows2.map(({z,facing})=>({z:-z,facing:-facing})).reverse(),...rows2],()=>[-1.195,-.745,-.295,.745,1.195]),
  lane,bounds:()=>[lane-.105,lane+.105],units:50,cabDepth:2.9,deskBack:0,
  windows:[...windows2.map(({at,width})=>({at:-at,width})).reverse(),...windows2],
})
