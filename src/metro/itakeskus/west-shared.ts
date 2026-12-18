import type {Ground} from '../../core/spatial.js'
import {crossedStreetPortal,type StreetThreshold} from '../access/street-portal.js'
import type {AccessRoute} from '../east-access/geometry.js'
import {fitsEastLeg} from '../east-access/walk.js'
import type {Point} from '../stations/frame.js'
import {activeItisMount,fitsItisWestLeg,itisAExitGate,type MountedItis} from './a-dispatch.js'
import {doors,ITAKESKUS,itisLocal,streetY} from './layout.js'

type Fit=(route:AccessRoute,at:Point,leg:0|1)=>boolean
type StepGround=Pick<Ground,'surface'|'tiles'|'eastAccess'>
const westDoors=(a:MountedItis,b:MountedItis)=>
  (a.door==='A'&&b.door==='B'||a.door==='B'&&b.door==='A')&&a.scene===b.scene&&
  a.originalItis===b.originalItis&&a.portal.contact===b.portal.contact
const offsets=({point:[x,y,z],outward}:StreetThreshold,at:Point)=>{
  const a=at[0]-x,b=at[2]-z,s=Math.sin(outward),c=Math.cos(outward)
  return {along:a*s-b*c,side:a*c+b*s,height:at[1]-y}
}

/** Two opposite public leaves in the same western vestibule. Contact
 * remains the one mounted atlas; this bounds intent, not a new floor. */
export function itisWestConnection(origin:MountedItis,peer:MountedItis){
  if(!activeItisMount(origin)||!activeItisMount(peer)||!westDoors(origin,peer))return
  const gate=itisAExitGate(peer.portal.threshold)
  const live=()=>activeItisMount(origin)&&activeItisMount(peer)
  const {point:street,outward}=origin.portal.threshold
  const belongs=(route:AccessRoute)=>route.station===ITAKESKUS&&route.door===origin.door&&
    route.id===origin.portal.entrance&&!route.lift&&(route.deck===0||route.deck===1)&&
    Math.hypot(route.street[0]-street[0],route.street[1]-street[1],route.street[2]-street[2])<1e-4&&
    Math.abs(route.outward-outward)<1e-4
  const fit:Fit=(route,at,leg)=>{
    const base=origin.door==='B'?fitsItisWestLeg:fitsEastLeg
    if(!belongs(route)||!live())return false
    if(base(route,at,leg))return true
    if(leg!==0||!at.every(Number.isFinite))return false
    const [x,y,z]=itisLocal(at)
    if(Math.abs(y-streetY)<=.04&&x>=-37.9&&x<=-31.1&&z>=5.61&&z<=14.65)return true
    // Preserve the jamb and the original adjoining floor near both
    // planes. Do not continue beyond the other public sill if no Ground
    // handoff has been proved in the same movement tick.
    return [origin,peer].some(m=>{
      const {along,side,height}=offsets(m.portal.threshold,at)
      return along>=-.66&&along<=.25&&Math.abs(side)<=.75&&Math.abs(height)<=.12
    })
  }
  function exit(route:AccessRoute,leg:0|1,before:Point,after:Point,ground:StepGround,street:Ground['eastAccess']){
    if(leg!==0||!belongs(route)||!live()||!street||ground.eastAccess!==street||
       ![...before,...after].every(Number.isFinite)||
       Math.hypot(after[0]-before[0],after[1]-before[1],after[2]-before[2])>.23||
       !crossedStreetPortal(gate,before,after,false))return
    const foot=ground.surface(after[0],after[2],after[1]),contact=peer.portal.contact
    if(!ground.tiles.has(foot.tile)||foot.object!==street||foot.kind!=='metro-access'||
       foot.blocked||foot.missing||!Number.isFinite(foot.y)||Math.abs(foot.y-after[1])>.025)return
    const y=contact.floor(before,after[0],after[2])
    if(y!==undefined&&Number.isFinite(y)&&Math.abs(y-after[1])<.025&&
       !contact.obstructed(before,[after[0],y,after[2]]))return peer.portal.entrance
  }
  return {fit,exit}
}
