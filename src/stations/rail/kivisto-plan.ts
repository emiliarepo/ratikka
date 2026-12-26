import {across,along} from './station-frame.js'
import type {LinePose} from '../../render/mesh.js'

/** One of the three ways up. It starts at the foot of the stairs, and distances count from there towards the lifts. */
export type KivistoEntry=LinePose & {exit:string,street:number,run:number,
  /** The doors to the street and the two lifts. */
  door:number,lift:number,
  /** The glass hall in the street. */
  ends:readonly [from:number,to:number]}
function entry(exit:string,x:number,z:number,way:-1|1,run:number,street:number,door:number,lift:number,ends:readonly [number,number]):KivistoEntry{
  const l=Math.hypot(.74,.673)
  return {exit,x,z,y:48.46,tx:-way*.74/l,tz:way*.673/l,run,street,door,lift,ends}
}
// Doors, lifts and halls are where OpenStreetMap has them. Escalators need the longer run than the 11 m of its two eastern stairs.
export const kivistoEntries=[
  entry('Vantaankoskentie',-5542.9,-16047.8,1,16,56,22.2,26.6,[-3.9,36.1]),
  entry('Topaasiaukio',-5449.4,-16133.3,1,13,55.75,17.2,25.8,[-9.1,30.7]),
  entry('Keimolantie',-5362.7,-16211.2,-1,13,55.3,17,24,[-10.8,29.3])
] as const

export const LOBBY=4.4
/** Keep overhead displays out of the approach to each of the three exit signs. */
export function inLobbyApproach(x:number,z:number){
  return kivistoEntries.some(p=>{
    const distance=-along(p,x,z)-LOBBY
    return distance>=0&&distance<9&&Math.abs(across(p,x,z))<DOOR+1.25
  })
}

/** Half the width of a hall, and half the width of its doors. */
export const HALF=3.3,DOOR=2.1

/** Where the walls of a glass hall stop a walker in the street. */
export function hallStops(p:KivistoEntry,x:number,z:number,y:number){
  if(Math.abs(y-p.street)>1.6)return false
  const s=along(p,x,z),r=Math.abs(across(p,x,z)),[from,to]=p.ends
  if(s<from-.4||s>to+.4||r>HALF+.4||Math.abs(s-p.door)<DOOR)return false
  return r>HALF-.25||s<0||s>to-.3
}
