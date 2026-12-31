import type {Batch,Point} from '../../../render/mesh.js'
import {localSurface} from '../../ground/spatial.js'

export type Ground=Parameters<typeof localSurface>[0]
type Knot=readonly [x:number,y:number,z:number,nx:number,nz:number,distance:number]
/** Where the paving of a quay ends, in metres behind the mapped edge of the sea, and how far below its top. */
const BACK=1.62,LIP=.15
/** The ground has reached the quay when it lies no deeper than this below the top. Nothing is filled beyond `REACH`: there a pier stands in open water. */
const NEAR=.4,REACH=9,STEP=.3,SEA=.2
const TURF=0x5d6138,GRAVEL=0x8b857a

/** The first firm ground behind a knot of the quay. Only the knot decides, so neighbours meet without a step. */
export function firm(p:Knot,ground:Ground){
  const l=Math.hypot(p[3],p[4])||1,at=(d:number)=>[p[0]-p[3]/l*d,p[2]-p[4]/l*d] as const
  for(let d=BACK;d<=REACH;d+=STEP){
    const [x,z]=at(d),high=localSurface(ground,x,z).y
    if(high<Math.max(p[1]-NEAR,SEA+.1))continue
    // A little further, so that the fill ends under the lawn and not on its torn edge.
    const [u,v]=at(d+.7),end=localSurface(ground,u,v)
    return {far:d,x:u,y:Math.min(end.y,p[1]-LIP)-.02,z:v,kind:end.id}
  }
  return null
}
/** The survey lets the ground drop to the seabed up to some metres before the wall, which left a trench of water behind the stones.
 * A strip of earth or gravel closes it, from under the paving to the first firm ground. */
export function backfill(batch:Batch,uv:number[],a:Knot,b:Knot,ground:Ground){
  const A=firm(a,ground),B=firm(b,ground)
  if(!A||!B||A.far<=BACK&&B.far<=BACK)return
  const back=(p:Knot):Point=>[p[0]-p[3]*(BACK-.06),p[1]-LIP,p[2]-p[4]*(BACK-.06)]
  batch.quad(back(a),back(b),[B.x,B.y,B.z],[A.x,A.y,A.z],A.kind<5?TURF:GRAVEL)
  uv.push(a[5],0,3,b[5],0,3,b[5],B.far,3,a[5],A.far,3)
}
