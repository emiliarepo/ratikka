import type {Node} from 'three/webgpu'
import {Fn,abs,acos,asin,clamp,cos,dot,exp,max,normalize,smoothstep,vec3} from 'three/tsl'
import {frost} from '../frost.js'
import type {SkyUniforms} from '../weather.js'
import type {Space} from './space.js'
import type {OpticsUniforms} from './steps.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
/** The least angle in degrees by which a six-sided crystal turns red, green and blue light. */
const BEND=vec3(21.5,21.9,22.35)
/** Metres of frosty air that show most of it. */
const DEPTH=900

/** What the low sun does in air full of ice. Crystals that lie any way throw a ring of 22 degrees around it, red inside, as none can turn the light
 * by less. Plates sink level, so they throw theirs to both sides at the height of the sun: the sun dogs. Their faces mirror it into a pillar, and
 * level needles add a pair of wings on top of the ring. The ice hangs in all of the air, so the far shore has it in front too. */
export const createHalo=({ray}:Pick<Space,'ray'>,sky:SkyUniforms,u:OpticsUniforms)=>Fn(([uv,z]:[V2,F])=>{
  const degrees=180/Math.PI,angle=(c:F)=>acos(clamp(c,-1,1)).mul(degrees)
  const d=normalize(ray(uv)).toVar(),up=u.vertical,flat=(v:V3)=>normalize(v.sub(up.mul(dot(v,up))))
  const high=asin(clamp(dot(d,up),-1,1)).toVar(),rise=high.mul(degrees).sub(asin(clamp(sky.sunDir.y,-1,1)).mul(degrees)).toVar()
  const off=angle(dot(d,u.sunEye)).toVar(),round=angle(dot(flat(d),flat(u.sunEye))).mul(cos(high)).toVar()
  const past=vec3(off).sub(BEND).toVar(),ring=smoothstep(-.35,.45,past).mul(exp(max(past,0).div(-1.7)).add(exp(max(past,0).div(-8)).mul(.16)))
  const beside=vec3(round).sub(BEND).toVar(),level=(wide:number)=>exp(rise.div(wide).mul(rise.div(wide)).negate())
  const dogs=smoothstep(-.35,.5,beside).mul(exp(max(beside,0).div(vec3(-2,-2.3,-2.9)))).mul(level(1.05))
  const circle=level(.45).mul(smoothstep(2,16,round)).mul(exp(round.div(-45)))
  const wide=abs(rise).mul(.055).add(.4).toVar(),pillar=exp(round.div(wide).mul(round.div(wide)).negate()).mul(exp(abs(rise).div(-6)))
  const wing=vec3(rise).sub(BEND).sub(round.mul(round).mul(.014)).toVar(),wings=smoothstep(-.35,.45,wing).mul(exp(max(wing,0).div(-1.5))).mul(exp(round.div(-8)))
  const ice=ring.mul(.13).add(dogs.mul(.95)).add(wings.mul(.32)).add(circle.mul(.05).add(pillar.mul(.7)))
  return sky.sunlight.mul(ice).mul(frost).mul(sky.sunBright).mul(exp(z.div(-DEPTH)).oneMinus())
})
