import type {Object3D} from 'three'
import type {Point,Station} from '../platforms/frame.js'

/** Level metres from one corner of a hall. u runs along dx, dz and v to the right of it.
 * A mirrored axis counts v to the left, so that both ends of a station can share one plan. */
export function hallAxis([x,,z]:Point,dx:number,dz:number,mirror:1|-1=1){
  return {dx,dz,mirror,
    world:(u:number,y:number,v:number):Point=>[x+dx*u-dz*v*mirror,y,z+dz*u+dx*v*mirror],
    local:(X:number,Z:number):[number,number]=>[(X-x)*dx+(Z-z)*dz,((Z-z)*dx-(X-x)*dz)*mirror],
    /** Move a model from the metres of the hall, drawn along +x and +z, to its place on the ground. */
    place(model:Object3D){
      const {x:u,y,z:v}=model.position
      model.position.set(x+dx*u-dz*v,y,z+dz*u+dx*v)
      model.rotation.y+=Math.atan2(-dz,dx)
    }}
}
export type HallAxis=ReturnType<typeof hallAxis>

/** Starts in the middle of an end of the island and leaves it at a right angle. */
export function islandEnd({platform:[a,b,c,d]}:Station,first=false,mirror:1|-1=1){
  const [l,r]=first?[a,d]:[c,b],span=Math.hypot(r[0]-l[0],r[2]-l[2])
  return {...hallAxis([(l[0]+r[0])/2,0,(l[2]+r[2])/2],(r[2]-l[2])/span,(l[0]-r[0])/span,mirror),span}
}
