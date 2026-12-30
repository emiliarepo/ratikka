import type {Batch,Point} from '../../../render/mesh.js'

/** Shapes stand with their back to -z and their length along x. */
export type Draw=(m:Batch)=>void
/** Numbers that look thrown, the same for every build. */
export const dice=(i:number)=>{const s=Math.sin(i*127.1+11.7)*43758.5453;return s-Math.floor(s)}

export function box(m:Batch,x:number,y:number,z:number,w:number,h:number,d:number,c:number){
  m.axis({x:0,y:0,z:0,tx:0,tz:-1},x,y,-z,w,h,d,c)
}
/** A patch on a face that looks along +z, turned by `tilt`. */
export function patch(m:Batch,x:number,y:number,z:number,w:number,h:number,c:number,tilt=0){
  const s=Math.sin(tilt),k=Math.cos(tilt)
  const at=(u:number,v:number):Point=>[x+u*k-v*s,y+u*s+v*k,z]
  m.quad(at(-w/2,-h/2),at(w/2,-h/2),at(w/2,h/2),at(-w/2,h/2),c)
}
export function disc(m:Batch,x:number,y:number,z:number,r:number,c:number,squash=1,turn=0){
  const at=(i:number):Point=>{
    const a=i*Math.PI/3,u=r*Math.cos(a),v=r*squash*Math.sin(a)
    return [x+u*Math.cos(turn)-v*Math.sin(turn),y,z+u*Math.sin(turn)+v*Math.cos(turn)]
  }
  m.quad(at(3),at(2),at(1),at(0),c)
  m.quad(at(0),at(5),at(4),at(3),c)
}
