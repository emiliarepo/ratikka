import type {Node} from 'three/webgpu'
import {abs,cos,fract,length,max,mod,normalize,pow,smoothstep,texture,vec2,vec3} from 'three/tsl'
import {type Finish} from '../../parts/platforms/gleam.js'

/** The landing under the escalators, with its three signal lamps. */
export const apronGleam:Finish=({place,eyeRay,map,plain})=>{
  const p=place.mul(1.93)
  const grain=texture(map,place).g
  const ray=eyeRay.xz.div(max(eyeRay.y.negate(),.09))
  const hit=p.add(ray.mul(grain.sub(.72).mul(.75).add(3.28)))
  const strip=smoothstep(.06,.68,abs(mod(hit.x.sub(.52).add(1.02),2.04).sub(1.02))).oneMinus()
  const reach=smoothstep(-1,1,hit.x).mul(smoothstep(3,4.7,abs(hit.y)).oneMinus())
  const signal=p.add(ray.mul(grain.sub(.72).mul(.42).add(2.49))).sub(vec2(.36,0))
  let lamps:Node<'vec3'>=vec3(.115,.102,.091).mul(strip).mul(reach)
  for(let i=-1;i<=1;i++){
    const d=signal.sub(vec2(0,1.6*i)).mul(vec2(.39,1.04))
    lamps=lamps.add((i===1?vec3(.31,.038,.027):vec3(.025,.206,.113)).mul(smoothstep(.05,.96,length(d)).oneMinus()))
  }
  const falloff=smoothstep(.04,1.95,p.x).mul(.33).add(.67)
  let seen:Node<'vec3'>=plain.mul(falloff.mul(smoothstep(0,.18,abs(fract(p.y.mul(.59)).sub(.5))).mul(.17).add(.83)))
  return seen.add(lamps.mul(grain.mul(.64).add(.42)).mul(pow(max(abs(normalize(eyeRay).y).oneMinus(),0),1.6)))
}

/** The ticket hall. */
export const hallGleam:Finish=({place,eyeRay,map,plain})=>{
  const p=place.mul(4.8)
  const grain=texture(map,place).g
  const ray=eyeRay.xz.div(max(eyeRay.y.negate(),.14))
  const lamp=p.x.add(ray.x.mul(grain.sub(.85).mul(.54).add(2.97)))
  const dist=abs(mod(lamp,2.56).sub(1.28))
  const grazing=abs(normalize(eyeRay).y).oneMinus()
  const strip=smoothstep(0,abs(ray.x).mul(.1).add(.44),dist).oneMinus()
  let seen:Node<'vec3'>=plain.mul(cos(p.x.sub(1.28).mul(2.454)).mul(.035).add(.885))
  return seen.add(vec3(.089,.094,.092).mul(grain).mul(strip).mul(grazing.mul(.83).mul(grazing).add(.17)))
}
