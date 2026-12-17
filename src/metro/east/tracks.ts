import {Group} from 'three'
import {Batch,paint,type LinePose} from '../../view/mesh.js'
import {rail} from '../../metrosilta/rail.js'
import {alignment,type Direction} from '../bore/alignment.js'
import type {Station} from '../stations/frame.js'
import {eastTrackOwnership} from './track-bounds.js'
import {createItisWestApproach} from './itis-west-approach.js'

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
  for(const d of directions){
    const own=eastTrackOwnership(d)
    if(!own||!d.corridorSections)throw Error('Cannot draw unreviewed east tracks')
    for(const s of d.corridorSections){
      const lo=Math.max(s.fromS,own.a),hi=Math.min(s.toS,own.b)
      if(lo>=hi)continue
      const size=Math.ceil((hi-lo)/60)
      for(let i=0;i<size;i++){
        const a=lo+(hi-lo)*i/size,b=i===size-1?hi:lo+(hi-lo)*(i+1)/size
        chunks.push(chunk(d,a,b,s.kind==='bridge'))
      }
    }
  }
  const itis=createItisWestApproach(directions,stations,material,formationView)
  group.add(itis.group)
  return {group,westSightline:itis.sightline,westFormation:itis.ground,update({x,y,z}:{x:number;y:number;z:number}){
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
  }}
}
