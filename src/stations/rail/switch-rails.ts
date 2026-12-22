import {xyz,type Batch,type LinePose} from '../../render/mesh.js'
import {crowded,fittings,sleeperAt,type Joint,type Track} from './turnouts.js'

const iron=0x59483f,head=0xc6c4bd,worn=0x8b8177
const FOOT=-.142

/** The blades, crossings and check rails of one joint, with the machine that throws the blades. */
export function drawJoint(joint:Joint,m:Batch){
  for(const {a,b,l,r,l1,r1,dull,guard} of fittings(joint).strips){
    if(guard&&crowded(joint,guard))continue
    m.quad(xyz(a,l),xyz(a,r),xyz(b,r1),xyz(b,l1),dull?worn:head)
    // Blades and points lie against another rail, so only their running side shows.
    for(const [u,v] of dull?[[l,l1],[r,r1]]:[[l,l1]])m.quad(xyz(a,u),xyz(a,u,FOOT),xyz(b,v,FOOT),xyz(b,v),iron)
  }
  const p=joint.shape.machine
  if(!p)return
  m.beam(xyz(p,-1.75,-.11,.3),xyz(p,.7,-.11,.3),.05,.04,iron)
  m.axis(p,-1.95,-.05,.3,.42,.25,.68,0x3e4543)
  m.axis(p,-1.95,.085,.3,.45,.04,.68,0xc2a039)
}

/** The parts of one length of plain rail that no switch replaces, as fractions of that length. */
export function plainRail(track:Track,joints:readonly Joint[],s:number,n:number,side:number){
  let parts:[number,number][]=[[0,1]]
  for(const joint of joints)for(const {track:owner,skip} of fittings(joint).skips){
    if(owner!==track||skip.side!==side)continue
    const from=(skip.a-s)/n,to=(skip.b-s)/n
    if(to<=0||from>=1)continue
    parts=parts.flatMap(([u,v]):[number,number][]=>[[u,Math.min(v,from)],[Math.max(u,to),v]]).filter(([u,v])=>v-u>1e-4)
  }
  return parts
}

export type Tie=[x:number,y:number,z:number,yaw:number,timber:boolean|undefined,length:number]
/** One sleeper, long enough for every track that rests on it. */
export function tie(track:Track,joints:Joint[],s:number,p:LinePose,timber?:boolean):Tie|null{
  const reach=sleeperAt(track,s,joints)
  if(!reach)return null
  const [x,y,z]=xyz(p,(reach.lo+reach.hi)/2,-.22-track.layer*.004)
  return [x,y,z,Math.atan2(-p.tx,-p.tz),reach.long||timber,reach.hi-reach.lo]
}
