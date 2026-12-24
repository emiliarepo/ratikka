import type {Matrix4} from 'three'
import type {Lamp} from '../../render/optics/lamps.js'

export type Tint=readonly [r:number,g:number,b:number]
/** Light from a fixture of a scene, in metres in the frame of the scene. */
export type Shine=(base:Matrix4,x:number,y:number,z:number,reach:number,power:number,tint:Tint)=>void

/** The lamps that scenes lit in this frame. They light the street like any other lamp. */
export function sceneLamps(){
  const lamps:Lamp[]=[]
  let night=0
  const shine:Shine=(base,x,y,z,reach,power,[r,g,b])=>{
    if(night<=0)return
    const e=base.elements
    lamps.push([e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14],reach,power*night,r,g,b])
  }
  return {lamps:lamps as readonly Lamp[],shine,begin(level:number){lamps.length=0;night=level}}
}
