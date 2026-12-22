import type {Matrix4} from 'three'
import {sides,transform,V,type Part} from '../life/kit.js'
import {wildlife} from '../wildlife/models.js'

/** A plain ten-litre bucket that hangs from the middle of its handle. */
export const bucketPart=(part:Part,count:number)=>part(count,({rod,tube})=>{
  rod(0x2f9e5b,new V(0,-.33,0),new V(0,-.09,0),.1,.14,14)
  rod(0x1f6f40,new V(0,-.1,0),new V(0,-.085,0),.128,.128,14)
  for(const s of [-1,1]){
    rod(0xb9c3ca,new V(s*.14,-.1,0),new V(s*.1,-.02,0),.006)
    rod(0xb9c3ca,new V(s*.1,-.02,0),new V(0,0,0),.006)
  }
  tube(0x2f9e5b,0,-.09,0,.14,.01,14)
})

export interface Flight {
  /** 0 on the ground, 1 in the air. */
  fly?:number
  /** 0 to 1: how far the beak has gone down to the ground. */
  peck?:number
  /** Seconds of walking, for the legs. Leave out when it stands. */
  walk?:number
  clock:number
}
/** One of the city's own birds, acting on cue. It faces negative z. */
export function bird(part:Part,species:'pigeon'|'seagull',size=1){
  const joints=new Map(wildlife[species].rig().parts.map(p=>[p.name,p]))
  const joint=(name:string)=>{
    const p=joints.get(name)
    if(!p)throw Error(`A ${species} has no ${name}`)
    return p
  }
  const solid=(...names:[string,number,number,number][])=>part(1,({add})=>{for(const [name,...at] of names)add(joint(name).geometry,undefined,...at)})
  const [,neck,front]=joint('head').pivot,[hip,high,back]=joint('legR').pivot,[wide,root,fore]=joint('flightR').pivot
  const trunk=solid(['body',0,0,0])
  const folded=solid(['wingL',...joint('wingL').pivot],['wingR',...joint('wingR').pivot])
  const head=solid(['head',0,0,0],['face',...joint('face').pivot])
  const leg=solid(['legR',0,0,0],['footR',...joint('footR').pivot])
  const wings=[solid(['flightL',0,0,0]),solid(['flightR',0,0,0])]
  return (parent:Matrix4,x:number,y:number,z:number,yaw:number,{fly=0,peck=0,walk,clock}:Flight)=>{
    // The models look the other way.
    const at=transform(transform(parent,x,y,z,0,yaw+Math.PI),0,0,0,0,0,0,size,size,size)
    const trot=walk===undefined?0:Math.sin(walk*11)
    // Lean over the feet.
    const hull=transform(transform(at,0,high,back,.6*peck),0,-high,-back)
    trunk(hull)
    head(hull,undefined,0,neck,front+Math.abs(trot)*.012,fly?.3:1.2*peck)
    for(const s of sides)leg(at,undefined,s*hip,high,back,fly?1.39:.5*s*trot)
    if(!fly){folded(hull);return}
    const wave=Math.sin(clock*(species==='seagull'?13:26)),flap=(.11+wave*(species==='seagull'?.54:.87))*fly
    for(const [i,s] of sides.entries())wings[i](hull,undefined,s*wide,root,fore,.1*Math.cos(clock*13),0,s*flap)
  }
}

