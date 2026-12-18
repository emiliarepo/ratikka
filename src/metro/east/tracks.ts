import {Group,type Object3D} from 'three'
import {Batch,paint,type LinePose} from '../../view/mesh.js'
import {rail} from '../../metrosilta/rail.js'
import {alignment,type Direction} from '../bore/alignment.js'
import type {Station} from '../stations/frame.js'
import {eastRailDrawPlan} from './track-bounds.js'
import {createItisWestApproach} from './itis-west-approach.js'

type EastChunkPlan=ReturnType<typeof eastRailDrawPlan>[number]
type CompiledEastRail={readonly plan:EastChunkPlan;readonly bed:Object3D;readonly ties?:Object3D}
const authoredEast=new WeakMap<object,{directions:readonly Direction[];stations:readonly Station[];group:Group;chunks:readonly CompiledEastRail[]}>()
const authoredEastObjects=new WeakSet<Object3D>()
export const isCompiledEastRail=(part:Object3D)=>authoredEastObjects.has(part)

export function compiledEastRail(source:object|undefined,directions:readonly Direction[],stations:readonly Station[],dir:0|1,s:number){
  const owner=source&&authoredEast.get(source)
  if(!owner||owner.directions!==directions||owner.stations!==stations)return
  const chunk=owner.chunks.find(c=>c.plan.direction===dir&&c.plan.a<=s&&s<c.plan.b)
  if(!chunk||chunk.bed.parent!==owner.group||chunk.ties&&chunk.ties.parent!==owner.group)return
  return {root:owner.group,parts:Object.freeze(chunk.ties?[chunk.bed,chunk.ties]:[chunk.bed]),
    a:chunk.plan.a,b:chunk.plan.b,covered:chunk.plan.s.kind==='covered'}
}

/** Geometry for only the new common passenger track. No terrain cutting,
 * bridge structure or fictional route through the hidden fitted tails. */
export function createEastTracks(directions:readonly Direction[],stations:readonly Station[],high:boolean,formationView=false){
  const group=new Group(),material=paint(),chunks:ReturnType<typeof chunk>[]=[]
  group.name='Eastern Metro running rails'
  function chunk(dir:Direction,start:number,end:number,bridge:boolean){
    const map=alignment(dir,stations),main=new Batch(),detail=new Batch()
    const pose=(s:number):LinePose=>{
      const p=map.pose(s),a=map.pose(s-.5),b=map.pose(s+.5)
      const dx=b.x-a.x,dz=b.z-a.z,u=Math.hypot(dx,dz)
      if(u<.001)throw Error('Missing native tangent under eastern railway')
      return {...p,tx:dx/u,tz:dz/u}
    }
    const rows=[start,...dir.points.filter(p=>start<p[0]&&p[0]<end).map(p=>p[0]),end]
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1],b=rows[i]
      // Same 1,524 mm running gauge and concrete sleeper strip as the
      // existing eastbound metro. Never manufacture a cut to hide a joint.
      rail(main,detail,pose(a),pose(b),1,bridge?'bridge':'bank',a-(dir.underpass?.[dir.id]??0),b-a)
    }
    const bed=main.add(group,material,'Metro rails · '+dir.id,true)!
    const ties=detail.add(group,material,'Metro sleepers · '+dir.id)
    const centre=pose((start+end)/2)
    return {bed,ties,centre,radius:(end-start)/2}
  }
  const sources:CompiledEastRail[]=[]
  authoredEastObjects.add(group)
  for(const plan of eastRailDrawPlan(directions)){
    const {d,a,b,s}=plan,part=chunk(d,a,b,s.kind==='bridge')
    chunks.push(part)
    authoredEastObjects.add(part.bed)
    if(part.ties)authoredEastObjects.add(part.ties)
    sources.push({plan,bed:part.bed,ties:part.ties??undefined})
  }
  const itis=createItisWestApproach(directions,stations,material,formationView)
  group.add(itis.group)
  const result={group,westSightline:itis.sightline,westFormation:itis.ground,update({x,y,z}:{x:number;y:number;z:number}){
    itis.update({x,y,z})
    for(const {bed,ties,centre,radius} of chunks){
      const d=Math.hypot(x-centre.x,z-centre.z)
      const near=Math.abs(y-centre.y)<37
      bed.visible=near&&d<650+radius
      bed.castShadow=high&&near&&d<150+radius
      if(ties)ties.visible=near&&d<(high?285:178)+radius
    }
  },dispose(){
    group.removeFromParent()
    for(const {bed,ties} of chunks){bed.userData.dispose();ties?.userData.dispose()}
    itis.dispose();material.dispose();group.clear()
    authoredEast.delete(result)
  }}
  authoredEast.set(result,{directions,stations,group,chunks:sources})
  return result
}
