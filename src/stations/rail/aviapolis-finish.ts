import {atan,cameraPosition,exp,float,fract,fwidth,materialEmissive,mix,normalize,positionWorld,smoothstep,texture,uv,vec2,vec3} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {dress,painted} from '../../render/dress.js'
import {paint} from '../../render/mesh.js'
import {chips} from './lentoasema-finish.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

/** The hall follows a wide bend. This circle keeps within 0.7 m of its middle. Along it, north is positive. */
export const BEND={x:-238.9,z:-15775.9,radius:1148.67} as const
/** Metres along the bend and across it. The right side, towards track 2, is positive. */
export function onBend(x:number,z:number){
  const u=x-BEND.x,v=z-BEND.z
  return {along:Math.atan2(u,v)*BEND.radius,across:Math.hypot(u,v)-BEND.radius}
}

/** Pale polished concrete in large fields. It mirrors the white ceiling and the light boxes, which hang `step`
 * metres apart on each side in turn, from `first` on. `ceiling` tells where the white ceiling is. */
export function polishedConcrete(level:number,boxes:{first:number,step:number,out:number,height:number},ceiling:readonly [from:number,to:number]){
  const map=chips(),middle=vec2(BEND.x,BEND.z)
  const bend=(p:V2)=>{
    const d=p.sub(middle).toVar()
    return vec2(atan(d.x,d.y).mul(BEND.radius),d.length().sub(BEND.radius))
  }
  const place=bend(positionWorld.xz).toVar(),s=place.x,r=place.y
  const soft=fwidth(r).add(.004).toVar()
  const line=(d:F,w=.008)=>smoothstep(soft.add(w),w*.4,d.abs()).mul(float(w*2).div(soft.add(w*2)).min(1))
  // Joints between the fields, one of them all the way along the platform.
  const joints=line(fract(s.div(5)).sub(.5).mul(5) as F).add(line(r.abs().sub(2.6) as F)).add(line(r as F)).min(1)
  // Broad clouds and worn paths, as the concrete dried and people walked.
  const cloud=texture(map,uv().mul(.021)).r.mul(1.5).add(texture(map,uv().mul(.0063)).g.mul(1.2)).sub(1.25)
  let stone:V3=mix(vec3(.62,.61,.585),painted,.35).mul(.56)
  stone=stone.mul(cloud.mul(.16).add(.98)).mul(joints.mul(-.38).add(1))
  const ray=normalize(positionWorld.sub(cameraPosition)).toVar(),rise=ray.y.abs().clamp(.02,1).toVar(),go=ray.xz.div(rise).toVar()
  const a=bend(positionWorld.xz.add(go.mul(boxes.height-level)) as V2).toVar(),b=bend(positionWorld.xz.add(go.mul(10.4-level)) as V2).toVar()
  const blur=go.length().mul(.085).add(.35).toVar()
  // The boxes on the right begin half a turn after those on the left.
  const right=smoothstep(-.4,.4,a.y),near=fract(a.x.sub(boxes.first).div(boxes.step).add(right.mul(.5)).add(.5)).sub(.5).mul(boxes.step).abs()
  const box=smoothstep(blur.add(2.6),float(2.4).sub(blur).max(0),near).mul(exp(a.y.abs().sub(boxes.out).div(blur.add(.4)).pow2().negate()))
    .mul(smoothstep(ceiling[0],ceiling[0]+4,a.x)).mul(smoothstep(ceiling[1],ceiling[1]-4,a.x))
  const white=smoothstep(8.4,5.2,b.y.abs()).mul(smoothstep(ceiling[0]-3,ceiling[0]+3,b.x)).mul(smoothstep(ceiling[1]+3,ceiling[1]-3,b.x))
  const facing=float(1).sub(rise),polish=facing.pow(5).mul(.6).add(.04).mul(cloud.mul(.2).add(.95))
  const mirror=vec3(1,.985,.95).mul(white.mul(.36)).add(vec3(1,.98,.94).mul(box.mul(1.9))).mul(polish)
  return dress(paint({map}),{colorNode:stone,emissiveNode:(materialEmissive as unknown as V3).add(mirror)})
}
