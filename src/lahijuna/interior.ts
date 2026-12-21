import {clamp} from '../core/route.js'
import {bodySections} from '../core/duties.js'
import {createSaloon} from '../interior/index.js'

export const lengths=[20.05,17.55,17.55,20.05]
export const centres=[-27.575,-8.775,8.775,27.575]
export const doorCentres=Object.freeze([-27.55,-12.45,-4.95,4.95,12.45,27.55])
export const sectionAt=(z:number)=>z< -17.55?0:z<0?1:z<17.55?2:3
export const doors=doorCentres.flatMap(z=>[-1,1].map(side=>({section:sectionAt(z),z,side,width:1.3})))
export const unit=(number:number)=>number>=1&&number<=81?number:1+Math.abs(number-638)%81
// Distances from the middle of the unit to the first riser, in metres.
// The low vestibules remain level across the full width of every door.
export const stairs=[{at:2.55,up:-1},{at:14.48,up:1},{at:20.62,up:-1},{at:28.85,up:1}]
export const tread=.295,rise=.52/3
export function floorAt(z:number){
  const d=Math.abs(z)
  const {at,up}=stairs.reduce((a,b)=>Math.abs(a.at-d)<Math.abs(b.at-d)?a:b)
  return .6+rise*clamp((d-at)*up/tread,0,3)
}

// The three-seat bank leaves the through aisle to the right of centre.
export const lane=.215
const rows=[-32.82,-31.62,-30.97,-29.77,-25.94,-24.74,-24.09,-22.89,-22.24,-21.04,
  -19.28,-18.08,-17.02,-15.82,-10.97,-9.77,-9.17,-7.97,-7.37,-6.17,-1.55,-.35,
  .35,1.55,6.27,7.47,8.07,9.27,9.87,11.07,15.82,17.02,18.08,19.28,
  21.04,22.24,22.89,24.09,24.74,25.94,29.77,30.97,31.62,32.82]
export const seats=rows.flatMap((z,i)=>{
  const bank=z>5&&z<12?[.745,1.195]:[-1.195,-.745,-.295,.745,1.195]
  return bank.map(x=>({x,z,section:sectionAt(z),facing:i%2?1:-1}))
})
const opening=(d:{z:number})=>[d.z-.48,d.z+.48] as const
export const sm5=createSaloon({
  lengths,centres,doors,seats,opening,halfWidth:1.6,joint:0,reach:[-33,33],lane,sill:.55,
  bounds:(z,x)=>x&&doorCentres.some(at=>Math.abs(at-z)<=.48)?[-1.27,1.27]:[lane-.105,lane+.105],
  sections:(route,s,flip)=>bodySections(route,s,lengths,flip),
  floorAt:p=>floorAt(p.z),eyeHeight:p=>floorAt(p.z)+1.62,cushion:s=>floorAt(s.z)+.57,
  pick:{angle:.24,reaches:(x,z)=>Math.hypot(x,z)<=1.75},
  desk:{z:32.25,x:.4},entry:{reach:2,through:1.2,aside:.8,pitch:-.12},
})
