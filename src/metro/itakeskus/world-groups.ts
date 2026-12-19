import {crossedStreetPortal,type StreetPortal} from '../access/street-portal.js'
import {doors,ITAKESKUS,itisWorld,platformY,streetY} from './layout.js'
import {itisProofFoot,itisVestibule} from './street-proof.js'
import type {Point,Station} from '../stations/frame.js'

type Alpha='A'|'B'|'C'|'D'
type Direction=0|1
type MouthName=Alpha|'D street'
const stationLabels=['A','B','C','D'] as const

// Eastern maps are not one island: near-side only C/D and two shared-hall
// bank directions for A/B are four *walk* representatives, not 4x4 paths.
export const itisWalkGroups = Object.freeze([
  {id:'west-hall-westbound-bank',entry:'A',exit:'B',deck:1,station:ITAKESKUS},
  {id:'west-hall-eastbound-bank',entry:'B',exit:'A',deck:0,station:ITAKESKUS},
  {id:'east-plaza-westbound-bank',entry:'C',exit:'C',deck:1,station:ITAKESKUS},
  {id:'itis-outer-turn-eastbound-bank',entry:'D',exit:'D',deck:0,station:ITAKESKUS},
] as const satisfies readonly {id:string,entry:Alpha,exit:Alpha,deck:Direction,station:string}[])

export const itisLiftGroups = Object.freeze([
  {id:'west-lift-paths',labels:['A','B'],decks:[0,1],witness:'actual cars and shared-landings to be resolved, not stair proxy'},
  {id:'east-C-lift',labels:['C'],decks:[1],witness:'separate real step-free route, not westbound stairs'},
  {id:'itis-D-lift',labels:['D'],decks:[0],witness:'separate real step-free route, distinguish inner mall and outer vestibule'},
] as const)

const plannedDirections = {A:[0,1],B:[0,1],C:[1],D:[0]} as const satisfies Record<Alpha,readonly Direction[]>
type StationIdentity=Pick<Station,'id'|'entrances'|'platforms'>

export function fitItisGroupPlan(station:StationIdentity){
  if(station.id!==ITAKESKUS||station.entrances.length!==4||station.platforms?.length!==2||
    !station.platforms.every(p=>p.length>2&&p.every(q=>Math.abs(q[1]-platformY)<.006)))return
  const states=stationLabels.flatMap(label=>{
    const candidates=station.entrances.filter(p=>p.label===label)
    if(candidates.length!==1)return []
    const [p]=candidates
    const directions=([0,1] as const).filter(n=>!!p.landings?.[n])
    if(p.id!==doors[label].id||directions.join()!==plannedDirections[label].join()||
       directions.some(n=>Math.abs(p.landings![n]![1]-platformY)>.006))return []
    const xy=label==='D'?itisVestibule.outer.p:doors[label].at
    const eye=itisWorld([xy[0],streetY,xy[1]]),pose:Point=[p.x,p.y,p.z]
    if(Math.hypot(pose[0]-eye[0],pose[2]-eye[2])>.06||Math.abs(pose[1]-streetY)>.22)return []
    return {label,key:p.id,legacyMarker:pose,physicalMouth:label==='D'?itisVestibule.outer.id:p.id,directions}
  })
  if(states.length!==4)return
  return {states,walks:itisWalkGroups,lifts:itisLiftGroups}
}

function pad(point:Point, bearing:number, forward:number, shift:number=0,dy:number=0):Point{
  const c=Math.cos(bearing),s=Math.sin(bearing)
  return [point[0]+forward*s+shift*c,point[1]+dy,point[2]-forward*c+shift*s]
}
const mouth = {
  A: {id:doors.A.id,at:doors.A.at,toward:doors.A.outside},
  B: {id:doors.B.id,at:doors.B.at,toward:doors.B.outside},
  C: {id:doors.C.id,at:doors.C.at,toward:doors.C.outside},
  D: {id:doors.D.id,at:doors.D.at,toward:itisVestibule.join.p},
  'D street': {id:itisVestibule.outer.id,at:itisVestibule.outer.p,toward:[112.42,9.83]},
} as const satisfies Record<MouthName,{id:string,at:readonly [number,number],toward:readonly [number,number]}>

type PortalProbe=Pick<StreetPortal,'station'|'entrance'|'threshold'|'group'|'contact'>
type Scene=PortalProbe['group']['parent']
export function itisStageAncestry(group:PortalProbe['group'],stageScene:Scene){
  let visible=true
  for(let at:Scene=group;at;at=at.parent){
    visible=visible&&at.visible
    if(at===stageScene)return visible?'stage-visible':'hidden-stage-mouth'
  }
  return 'foreign-stage-parent'
}
/** A read-only structural check for a registered physical threshold in the
 * real Stage. No loading, no pose mutation, no receipt or visual signoff.
 * A failure for an unmounted study is intentional even if the pak knows it.
 * Pose continuity uses a representative ordinary-input replay separately.
 */
export function itisStageMouthProbe(name:MouthName,stageScene:Scene,doors:readonly PortalProbe[]){
  const expected=mouth[name],matches=doors.filter(p=>p.station===ITAKESKUS&&p.entrance===expected.id)
  if(!stageScene||matches.length!==1)return 'unmounted-or-ambiguous'
  const [door]=matches,t=door.threshold
  const ancestry=itisStageAncestry(door.group,stageScene)
  if(ancestry!=='stage-visible')return ancestry
  const {at,toward}=expected, local:Point=[at[0],streetY,at[1]]
  const yExpected=itisProofFoot(local,0)
  const pos=itisWorld(local),out=itisWorld([toward[0],streetY,toward[1]])
  const angle=Math.atan2(out[0]-pos[0],pos[2]-out[2])
  if(yExpected===undefined||![...t.point,t.outward,t.halfWidth].every(Number.isFinite)||
    Math.hypot(t.point[0]-pos[0],t.point[2]-pos[2])>.22||Math.abs(t.point[1]-yExpected)>.16||
    Math.cos(t.outward-angle)<.97)return 'wrong-threshold'
  const from=pad(t.point,t.outward,.12),to=pad(t.point,t.outward,-.12)
  if(!crossedStreetPortal(t,from,to,true)||!crossedStreetPortal(t,to,from,false)||
      crossedStreetPortal(t,pad(t.point,t.outward,.12,t.halfWidth+.2),pad(t.point,t.outward,-.12,t.halfWidth+.2),true)||
      crossedStreetPortal(t,pad(t.point,t.outward,.12,0,-4),pad(t.point,t.outward,-.12,0,-4),true))return 'threshold-selectivity'
  for(const [a,b] of [[from,to],[to,from]]){
    const y=door.contact.floor(a,b[0],b[2])
    if(y===undefined||!Number.isFinite(y)||Math.abs(y-t.point[1])>.085||door.contact.obstructed(a,[b[0],y,b[2]]))
      return 'missing-shared-contact'
  }
  return 'mounted-threshold-only'
}
