import * as T from 'three'
import type {NodeMaterial} from 'three/webgpu'
import {number} from './gpu/nodes.js'

/** Seconds that a puff may begin before the first one. */
const EARLY=6
/** Up to `count` small things of a few `kinds` in one draw call. They fly by themselves in the shader, and the oldest one makes room.
 * `paint` gets the clock and the night, and reads the rows `born`, `motion` and `look` that `add` writes. */
export function particles<K extends string>(name:string,kinds:readonly K[],count:number,paint:(u:Record<'tm'|'night',ReturnType<typeof number>>)=>NodeMaterial){
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,-.5,.5,0,.5,.5,0],3))
  g.setIndex([0,1,2,2,1,3])
  const rows=['born','motion','look'].map(row=>{
    const a=new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage)
    g.setAttribute(row,a)
    return a
  })
  g.instanceCount=count
  const u={tm:number(),night:number()},material=paint(u)
  // The vertices live in world space in the shader. Give the phone's upload
  // queue a position near the effect instead of the centre of the city.
  const extent=g.boundingSphere=new T.Sphere(new T.Vector3(),1)
  const mesh=new T.Mesh(g,material)
  mesh.name=name
  mesh.frustumCulled=false
  mesh.matrixAutoUpdate=false
  mesh.renderOrder=20
  mesh.visible=false
  // Seconds of the day do not fit a float exactly, so count from the last quiet moment.
  let next=0,epoch=0,until=-Infinity,first=count,last=-1
  return {
    mesh,
    /** Start one puff at a clock time, which may lie a little ahead. */
    add(kind:K,clock:number,x:number,y:number,z:number,vx:number,vy:number,vz:number,life:number,from:number,to:number,alpha:number){
      // Not everything begins in order. Whatever moves this moment changes the age of all that flies already.
      if(clock>until||clock<epoch)epoch=clock-EARLY
      extent.center.set(x,y,z)
      rows[0].setXYZW(next,x,y,z,clock-epoch)
      rows[1].setXYZW(next,vx,vy,vz,life)
      rows[2].setXYZW(next,from,to,kinds.indexOf(kind),alpha)
      first=Math.min(first,next);last=Math.max(last,next)
      next=(next+1)%count
      until=Math.max(until,clock+life)
    },
    update(clock:number,night:number){
      mesh.visible=clock<until&&clock>=epoch
      if(!mesh.visible)return
      u.tm.value=clock-epoch
      u.night.value=night
      if(last>=0)for(const a of rows){
        a.clearUpdateRanges()
        a.addUpdateRange(first*4,(last-first+1)*4)
        a.needsUpdate=true
      }
      first=count;last=-1
    },
    clear(){
      until=-Infinity
      mesh.visible=false
      ;(rows[1].array as Float32Array).fill(0)
      first=0;last=count-1
    },
    dispose(){g.dispose();material.dispose();mesh.removeFromParent()},
  }
}
