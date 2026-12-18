import {crossedStreetPortal,type StreetThreshold} from '../access/street-portal.js'
import {bend,type XZ} from '../keilaniemi/geometry.js'
import type {Layout} from '../passage/walk.js'
import type {Point,Station} from '../stations/frame.js'
import {aaltoAFits,aaltoATestedCity} from './a-approach.js'
import {AALTO,AALTO_CAMPUS} from './layout.js'

// Same A gallery, a separate southeast public threshold. XYZ is the
// archived local frame; the door X/Z and paired public ways are mapped.
// The level is the existing tested A floor, 1.85 cm below the city sill,
// not a newly surveyed finish elevation or a verified accessible route.
export const AALTO_SOUTHEAST='n5026528602'
const mouth:Point=[-6665.939432058483,6.69,-1654.147666329518]
const sideJoin:XZ=[-6677.34885282442,-1658.0216304343194]
const streetFoot:XZ=[-6664.814216505736,-1653.687893002294]
const inward=Math.atan2(sideJoin[0]-mouth[0],mouth[2]-sideJoin[1])
export const aaltoSouthThreshold:StreetThreshold={point:mouth,outward:inward+Math.PI,halfWidth:1.16}
export const aaltoSouthPaving={x:streetFoot[0],z:streetFoot[1],
  bearing:Math.atan2(mouth[0]-streetFoot[0],streetFoot[1]-mouth[2])}
export const aaltoSouthCrossed=(from:Point,to:Point)=>crossedStreetPortal(aaltoSouthThreshold,from,to,true)
export function allowAaltoSouth(stations:readonly Station[],manifest:string|undefined,{hostname,search}:Pick<Location,'hostname'|'search'>){
  const flags=new URLSearchParams(search)
  return manifest===aaltoATestedCity&&['localhost','127.0.0.1','[::1]'].includes(hostname)&&
    flags.has('qa')&&flags.has('aalto-a-street')&&flags.has('aalto-southeast-street')&&aaltoAFits(stations)
}

// A 12.049 m mapped branch leads to the broad A lead-in; it turns to the
// exact native gallery *before* the powered bank. Do not author another
// escalator, another hall, or another platform for a separate doorway.
const leadS=19.59
export function fitAaltoSouthPassage(a:Layout){
  if(a.station.id!==AALTO||a.entrance!==AALTO_CAMPUS||a.aalto?.door!=='A'||!a.hall)
    throw Error('The southeast doorway requires the existing campus A passage')
  const t=a.sample(leadS),first=a.flights[0],tail:XZ=[t.x,t.z]
  if(first.s-leadS<1.89||first.s-leadS>1.93||Math.abs(t.y-mouth[1])>.005||t.carry)
    throw Error('The existing A gallery no longer fits the southeast branch')
  const arc=bend([mouth[0],mouth[2]],tail,inward,t.bearing,5.92,2.38)
  const delta=arc.length-leadS,drawWidth=(s:number)=>1.28+.54*Math.max(0,Math.min(1,(s-8.25)/5.2))
  const length=a.length+delta,f=a.aalto
  const sample=(s:number,offset=0)=>{
    if(s>=arc.length)return a.sample(s-delta,offset)
    const p=arc.pose(Math.max(0,s)),w=drawWidth(s)
    return {x:p.px+offset*Math.cos(p.bearing),y:mouth[1],z:p.pz+offset*Math.sin(p.bearing),
      bearing:p.bearing,half:Math.min(w-.32,a.sample(leadS).half),carry:0,slope:0}
  }
  const flights=f.flights.map(k=>({...k,s:k.s+delta}))
  const hall={...a.hall,start:a.hall.start+delta,end:a.hall.end+delta,
    fixtures:a.hall.fixtures.map(k=>({...k,s:k.s+delta})),
    obstacles:a.hall.obstacles.map(k=>({...k,s:k.s+delta}))}
  const route:Layout={...a,entrance:AALTO_SOUTHEAST,sample,length,flights,hall,
    breaks:[0,arc.length,...a.breaks.filter(s=>s>leadS).map(s=>s+delta)],
    aalto:{...f,length,flights,halls:[f.halls[0]+delta,f.halls[1]+delta],
      landings:[f.landings[0]+delta,f.landings[1]+delta],
      machines:f.machines.map(k=>({...k,s:k.s+delta}))}}
  return {route,arc,delta,campusDistance:leadS,drawWidth}
}
