import * as T from 'three'
import type {Route} from '../../core/route.js'
import type {NightWork} from './night-work.js'

/** One indexed strip per shift. Reversing over a gap fills it without adding a second surface. */
export function swept(route:Route,shift:NightWork){
  const vertices:number[]=[],brush=shift.tool==='brush'
  for(let i=0;i<=shift.marks.length;i++){
    const {x,y,z,tx,tz}=route.pose(Math.min(shift.from+i,shift.to))
    for(const side of [-1,1]){
      const mid=brush?side*.51:side*.5,width=brush?.5:.03
      for(const d of [mid-width,mid+width])vertices.push(x-tz*d,y+(brush?.012:.018),z+tx*d)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  const indices=new T.Uint16BufferAttribute(new Uint16Array(shift.marks.length*12),1)
  geo.setIndex(indices)
  geo.setDrawRange(0,0)
  const mat=new T.MeshBasicMaterial({color:brush?0x343b44:0xe6e1d1,transparent:true,opacity:brush?.73:.82,side:T.DoubleSide,depthWrite:false})
  const mesh=new T.Mesh(geo,mat)
  let count=0
  return {mesh,update(){
    if(count===shift.covered)return
    count=shift.covered
    let at=0
    for(let i=0;i<shift.marks.length;i++)if(shift.marks[i]){
      for(const k of [4*i,4*i+2]){
        indices.array.set([k,k+1,k+4,k+1,k+5,k+4],at)
        at+=6
      }
    }
    indices.needsUpdate=true
    geo.setDrawRange(0,at)
  },dispose(){mesh.removeFromParent();geo.dispose();mat.dispose()}}
}
