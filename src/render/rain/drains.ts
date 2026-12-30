import {CustomBlending,OneFactor,OneMinusSrcAlphaFactor} from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,abs,attribute,atan,cameraPosition,clamp,exp,length,max,mix,normalize,positionWorld,smoothstep,varying,vec2,vec3,vec4} from 'three/tsl'
import {grain3} from '../gpu/grain.js'
import {steady} from '../gpu/nodes.js'
import {tones} from '../rainlight/shaders.js'
import {rainClock,raining,soaking} from './air.js'

type F=Node<'float'>
/** Half the width and half the length of the slots of a grate, in metres. */
const SLOTS=[.144,.3] as const
let shared:NodeMaterial|undefined

/** The street drinks: threads of water run together towards a grate from all sides, gather pace, and fall between its bars. The colour of a corner
 * says how far it lies from the middle of the grate. All grates share this. */
export const drainWater=()=>shared??=create()

function create(){
  const material=new NodeMaterial()
  Object.assign(material,{name:'Water into a drain',transparent:true,depthWrite:false,fog:false,lights:false,
    blending:CustomBlending,blendSrc:OneFactor,blendDst:OneMinusSrcAlphaFactor})
  material.fragmentNode=Fn(()=>{
    const q=varying(attribute<'vec3'>('color','vec3')).xy.toVar(),slot=vec2(...SLOTS),near=clamp(q,slot.negate(),slot),off=q.sub(near).toVar(),far=length(off).toVar(),t=rainClock
    const eye=normalize(cameraPosition.sub(positionWorld)).toVar(),fade=smoothstep(14,30,length(cameraPosition.sub(positionWorld))).oneMinus()
    const strong=smoothstep(.35,.9,soaking).mul(raining.mul(.75).add(.25)).toVar()
    // Threads lie across the way to the nearest slot. They are finer and faster the closer they come.
    const round=atan(off.x,off.y.abs().add(.02)).toVar(),run=far.add(.001).pow(1/3).negate()
    const thread=(wide:number,pace:number,shift:number):F=>grain3(vec3(round.mul(wide).add(near.y.mul(wide*4)),run.mul(9).sub(t.mul(pace)),shift))
    const threads=thread(5.5,2.6,.5).mul(.6).add(thread(13,3.7,7.5).mul(.4)).toVar()
    // Most of it comes along the kerb.
    const along=smoothstep(.16,.5,abs(off.y).div(max(far,.01))).mul(.65).add(.35),sheet=exp(far.mul(-3.4)).mul(along).mul(smoothstep(.35,.62,abs(q.x)).oneMinus())
    const lip=smoothstep(0,.05,abs(far.sub(.012))).oneMinus(),bars=smoothstep(.35,.75,abs(q.y.div(.063).fract().sub(.5)).mul(2)),drop=grain3(vec3(q.x.mul(46),q.y.mul(9),t.mul(7)))
    const inside=smoothstep(0,.004,far).oneMinus(),falling=inside.mul(bars.oneMinus()).mul(smoothstep(.45,.8,drop))
    const white=smoothstep(.5,.78,threads).mul(sheet).add(lip.mul(smoothstep(.3,.7,threads)).mul(.7)).mul(inside.oneMinus()).add(falling.mul(.7)).mul(strong).mul(fade).toVar()
    // Below the threads the film is dark and shows the sky along the ground.
    const film=sheet.mul(inside.oneMinus()).mul(strong).mul(fade).mul(.55).toVar(),away=eye.y.oneMinus().clamp(0,1).pow(5).mul(.8).add(.04)
    const sky=mix(tones.skyMid,tones.horizon,.4) as unknown as Node<'vec3'>,cover=max(film,white.mul(.75)).toVar()
    return vec4(sky.mul(film.mul(away).add(white.mul(.55))),cover)
  })()
  return steady(material)
}
