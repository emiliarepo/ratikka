import {initialLevel} from '../../render/levels.js'
import type {Node} from 'three/webgpu'
import {abs,dot,float,length,max,min,mix,modelWorldMatrix,normalWorldGeometry,normalize,positionView,select,sign,smoothstep,step,varying,vec3,vec4} from 'three/tsl'
import {cabGlow} from '../../render/gpu/lamplight.js'
import {openSky} from '../../render/gpu/lit.js'
import {tones,windowSun} from '../../render/rainlight/shaders.js'

type F=Node<'float'>
const one=float(1)
export const skyLight=smoothstep(.04,.44,tones.skyMid.b)

// Follow a ray from the controls to the first pane it meets. The rubber
// pillars and roof cut the light separately on each side as the car turns.
export function throughCab(p:Node<'vec3'>,daylight:F,depth:F,rake:F,width:F,top:F){
  const lamplit=one.sub(smoothstep(.17,.36,windowSun))
  const lamp=normalize(cabGlow.xyz.add(vec3(0,.001,0)))
  const direction=mix(tones.sunDir,lamp,lamplit.mul(smoothstep(0,.02,cabGlow.w))).toVar()
  const ray=vec4(direction,0).mul(modelWorldMatrix).xyz.toVar()
  const up=normalWorldGeometry.y.clamp(0,1)
  const sky=mix(vec3(.51,.58,.64),tones.skyMid,.34).mul(daylight).mul(windowSun.mul(.57).add(.53)).mul(openSky)
  // At phone resolution omit the narrow shadow of the pillar. A single
  // broad band crosses the shelf as the light moves between the panes.
  if(initialLevel.compact){
    const fromSide=ray.x.mul(p.x).add(width.sub(.95))
    const across=max(fromSide,ray.y.mul(rake).sub(ray.z).sub(depth.mul(.43)))
    const key=smoothstep(.04,.31,across).mul(up.mul(.65).add(.35)).mul(openSky)
    const power=windowSun.add(cabGlow.w.min(1).mul(lamplit).mul(.56))
    return varying(sky.mul(up.mul(3).add(1)).add(vec3(5.5,3.8,2).mul(key).mul(power)))
  }
  const front=depth.sub(rake.mul(p.y.sub(.97))).div(max(.025,ray.y.mul(rake).sub(ray.z))).toVar()
  const side=width.sub(p.x.mul(sign(ray.x))).div(max(.025,abs(ray.x))).toVar()
  const hit=p.add(ray.mul(min(front,side))).toVar()
  const rail=abs(abs(hit.x).sub(width))
  const pillar=select(front.lessThan(side),rail,depth.add(ray.z.mul(side)).sub(rake.mul(hit.y.sub(.97))))
  const clear=smoothstep(.04,.135,pillar).mul(one.sub(smoothstep(top.sub(.09),top,hit.y)))
    .mul(one.sub(smoothstep(1.38,1.62,depth.add(ray.z.mul(side))).mul(step(side,front))))
  const beam=clear.mul(openSky)
  const lamps=vec3(5.2,2.38,.73).mul(lamplit).mul(cabGlow.w.min(1)).mul(one.sub(smoothstep(2.4,4,length(positionView))))
  const direct=vec3(6.6,4.7,2.4).mul(windowSun).add(lamps)
  const facing=dot(normalWorldGeometry,direction).clamp(0,1)
  return sky.mul(up.mul(3.2).add(1.15)).add(direct.mul(beam).mul(facing.mul(.82).add(.18)))
}
