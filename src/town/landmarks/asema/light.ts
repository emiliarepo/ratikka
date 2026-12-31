import type {Node} from 'three/webgpu'
import {Fn,If,abs,clamp,dot,float,floor,fract,fwidth,length,materialEmissive,materialReference,max,min,mix,positionLocal,pow,select,smoothstep,sqrt,step,vec2,vec3} from 'three/tsl'
import {dress,ink,painted} from '../../../render/dress.js'
import {number,steady} from '../../../render/gpu/nodes.js'
import type {atelier} from './atelier.js'

type F=Node<'float'>
type V2=Node<'vec2'>
const one=float(1),dusk=number(),p=positionLocal,y=p.y
const pool=(uv:V2)=>one.div(dot(uv,uv).add(1))
const fleck=Fn(([p]:[V2])=>{
  const q=fract(p.xyx.mul(vec3(.1031,.1030,.0973))).toVar()
  q.addAssign(dot(q,q.yzx.add(33.33)))
  return fract(q.x.add(q.y).mul(q.z))
})
const block=Fn(()=>{
  const colour=painted.toVar(),granite=ink.r.greaterThan(ink.g.mul(1.25)).and(ink.r.greaterThan(.157))
  // Broken courses of rose granite, with mortar fading below pixel size.
  const uv=vec2(p.x.add(p.z).mul(.746),y.mul(1.72)).toVar(),span=max(fwidth(uv),vec2(.0001)).toVar()
  uv.x.addAssign(floor(uv.y).mul(.5))
  const joint=abs(fract(uv.add(.5)).sub(.5)),line=vec2(1).sub(smoothstep(vec2(0),span.add(.016),joint)).toVar()
  const strength=one.sub(smoothstep(.09,.47,span.y)),grain=fleck(floor(vec2(p.x.add(p.z),y).mul(76))),tone=fleck(floor(uv))
  const portal=one.sub(smoothstep(10.85,11.02,abs(p.x.add(47.5))))
  const ashlar=one.sub(portal.mul(step(-2,p.z)).mul(step(12.73,y))),speck=one.sub(smoothstep(.012,.042,max(span.x,span.y)))
  // Catch a thin highlight on the lower lip of each recessed bed joint.
  const lip=one.sub(smoothstep(.016,span.y.add(.048),abs(fract(uv.y).sub(.048))))
  const chisel=lip.mul(.23).sub(max(line.x,line.y).mul(.56))
  const basal=one.sub(smoothstep(4,6.6,y)).mul(.21)
  const tooling=grain.sub(.5).mul(.21).mul(speck).add(ashlar.mul(tone.sub(.5).mul(.34).add(chisel))).sub(basal)
  colour.mulAssign(select(granite,strength.mul(tooling),0).add(1))
  // The four faces of the clock tower have the same coursing. Integrate
  // each joint over the pixel footprint, then converge on its mean tint.
  const delta=abs(p.xz.sub(vec2(4.49,-32.02))).toVar(),across=min(delta.x,delta.y).sub(2.61).toVar()
  const size=vec2(.475,.73),local=vec2(across,y.sub(5.1095)).toVar(),fw=max(fwidth(local),vec2(.0001)).toVar()
  If(abs(max(delta.x,delta.y).sub(4.22)).lessThan(.001).and(abs(across).lessThan(1.42)).and(y.greaterThan(5.06)).and(y.lessThan(40.55)),()=>{
    const d=abs(fract(local.div(size).add(.5)).sub(.5)).mul(size),w=vec2(.026,.019)
    const crisp=clamp(fw.add(w).mul(.5).sub(d).div(fw),vec2(0),min(vec2(1),w.div(fw)))
    const coverage=mix(crisp,w.div(size),smoothstep(size.mul(.48),size,fw)).toVar()
    colour.mulAssign(one.sub(max(coverage.x.mul(.43),coverage.y.mul(.59))))
  })
  return colour.mul(mix(.68,1,smoothstep(3.66,5.53,y)))
})()
// Falloff on the arch, paired figures, tower piers and copper lantern.
const flood=Fn(()=>{
  const dx=abs(p.x.add(47.5)).toVar(),tower=one.sub(smoothstep(4.5,5.1,max(abs(p.x.sub(4.49)),abs(p.z.add(32.02)))))
  const halo=pool(vec2(dx.sub(15).mul(.57),y.sub(10.95).mul(.43))).mul(smoothstep(-2,3,p.z))
  const arch=pool(vec2(length(vec2(dx,max(0,y.sub(12.75)))).sub(8.75).mul(.6),y.sub(15).mul(.078))).mul(smoothstep(-3,.5,p.z))
  const wash=pool(vec2(y.sub(39).mul(.08),0)).mul(tower)
  return ink.mul(vec3(1,.844,.63)).mul(dusk.mul(arch.mul(.14).add(halo.mul(.58)).add(wash.mul(.18)).add(.07)))
})()

// Broad reflections and the silhouettes of interior piers. Keep the
// changes slow enough to hold together from a moving vehicle.
const x=p.x.add(p.z),fromArch=abs(p.x.add(47.5))
const vault=Fn(()=>{
  const hall=one.sub(smoothstep(5.5,6.35,fromArch))
  const rake=abs(y.sub(12.31).sub(sqrt(max(0,one.sub(fromArch.div(6.7).pow2()))).mul(4.9)))
  return one.sub(hall.mul(one.sub(smoothstep(.17,.43,rake))).mul(step(-2,p.z)).mul(.6))
})()
// The opal lamps have neither. They only share the shader, and a number of their own tells them apart.
const opal=materialReference('opal','float') as unknown as F
const pane=painted.mul(mix(mix(.67,1.22,smoothstep(.31,.77,fract(x.mul(.12).add(y.mul(.036))))).mul(vault)
  .mul(one.sub(one.sub(smoothstep(.067,.12,abs(fract(x.mul(.158)).sub(.71)))).mul(.25))),1,opal))
const room=Fn(()=>{
  const reveal=smoothstep(.04,.08,abs(fract(x.add(y.mul(.11)).mul(.162)).sub(.49))).mul(.64).add(.36)
  const lintel=one.sub(step(8.7,y).mul(one.sub(smoothstep(.04,.29,abs(y.sub(10.63))))).mul(.34))
  return materialEmissive.mul(mix(reveal.mul(vault).mul(lintel).mul(ink.g.mul(1.66).add(.24)),1,opal))
})()

// All light is local to the model. Neither floodlights nor interior lights
// need a shadow pass or affect the lighting budget of surrounding tiles.
export function lighting(materials: ReturnType<ReturnType<typeof atelier>['finish']>){
  const {stone,warm,dim,cold,opal}=materials
  if(!stone || !warm || !dim || !cold || !opal)throw new TypeError('Incomplete station lighting materials')
  // The glow of a material follows the night too.
  dress(stone,{colorNode:block,emissiveNode:materialEmissive.add(flood)})
  for(const mat of [warm,dim,cold,opal])dress(Object.assign(mat,{opal:mat===opal?1:0}),{colorNode:pane,emissiveNode:room})
  for(const mat of [stone,warm,dim,cold,opal])steady(mat,dusk)
  return (night: number)=>{
    dusk.value=night
    stone.emissive.setHex(0xffdbc3).multiplyScalar(.009+.003*night)
    warm.emissive.setHex(0xffb565).multiplyScalar(.72*night)
    dim.emissive.setHex(0xfac393).multiplyScalar(.175*night)
    cold.emissive.setHex(0x779aba).multiplyScalar(.046*night)
    opal.emissive.setHex(0xffebbd).multiplyScalar(.14+1.67*night)
  }
}
