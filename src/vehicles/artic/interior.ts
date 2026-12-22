import {bodySections} from '../../travel/duties.js'
import {createSaloon} from '../saloon/index.js'
import {centres,doors,lengths,seats,type Door} from '../saloon/layout.js'

const limit=14.97
const opening=(d:Door)=>[d.z-d.width/2+.17,d.z+d.width/2-.17] as const
const clear=(z:number,side:number)=>doors.some(d=>d.side===side&&z>=opening(d)[0]&&z<=opening(d)[1])
export const x54=createSaloon({
  lengths,centres,doors,seats,opening,halfWidth:1.2,joint:.397,reach:[-limit,limit],lane:0,sill:.27,
  bounds:(z,x)=>clear(z,Math.sign(x))?[-1,1]:[-.14,.14],
  sections:(route,s,flip)=>bodySections(route,s,lengths,flip),
  floorAt:()=>.43,eyeHeight:()=>1.98,cushion:()=>.93,
  pick:{angle:.24,reaches:(x,z)=>Math.hypot(x,z)<=1.75},
  desk:{z:14.1,x:2},entry:{reach:1.6,through:.99,aside:.74,pitch:-.12},
})
