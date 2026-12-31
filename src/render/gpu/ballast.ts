import {Fn,abs,exp,float,floor,fract,fwidth,length,max,min,mix,positionLocal,smoothstep,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {grain,speck} from './grain.js'

type F=Node<'float'>
type V2=Node<'vec2'>
const one=float(1),pixel=length(fwidth(positionLocal))
/** Full below `size` metres to a pixel, gone when the pattern would shimmer. */
const near=(size:number)=>one.sub(smoothstep(size*.25,size,pixel))

/** Broken stone between the rails, `offset` metres from the middle of the track. The dust of the wheels has browned what lies beside them. */
export function ballast(at:V2,offset:F){
  const p=at.mod(64).mul(19),i=floor(p).toVar(),f=fract(p).toVar()
  const search=Fn(()=>{
    const close=vec2(9,9).toVar(),own=vec2(0).toVar()
    for(const x of [-1,0,1])for(const y of [-1,0,1]){
      const cell=i.add(vec2(x,y)).toVar(),seed=vec2(speck(cell.add(.5)),speck(cell.add(37.5))).toVar()
      const away=vec2(x,y).add(seed.mul(.8).add(.1)).sub(f).toVar(),d=max(abs(away.x.add(away.y.mul(seed.x.sub(.5)))),abs(away.y.sub(away.x.mul(seed.y.sub(.5))))).toVar()
      own.assign(d.lessThan(close.x).select(seed,own))
      close.assign(vec2(min(close.x,d),d.lessThan(close.x).select(close.x,min(close.y,d))))
    }
    return vec4(own,smoothstep(.02,.22,close.y.sub(close.x)),close.x)
  })().toVar()
  const fine=near(.05),edge=mix(float(.72),search.z,fine),tone=mix(float(.9),mix(.5,1.45,search.x),fine)
  const dirt=grain(at.mod(64).mul(1.7)).mul(.4).add(grain(at.mod(64).mul(7)).mul(.25)).add(.66)
  const rust=exp(offset.sub(.76).div(.3).pow2().negate()).mul(.6).add(.12)
  const colour=mix(mix(vec3(.21,.2,.187),vec3(.25,.212,.168),search.y),vec3(.15,.092,.055),rust).mul(tone).mul(edge.mul(.85).add(.15)).mul(dirt)
  const sleeper=mix(vec3(.25,.24,.222),vec3(.15,.1,.066),rust).mul(dirt)
  return {colour,sleeper,height:one.sub(search.w).mul(edge).mul(fine)}
}
