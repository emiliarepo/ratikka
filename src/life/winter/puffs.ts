import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,attribute,cameraProjectionMatrix,cameraViewMatrix,clamp,dot,exp,float,floor,fract,max,mix,normalize,positionGeometry,select,sin,
  smoothstep,sqrt,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {among} from '../../render/gpu/nodes.js'
import {cleared} from '../../render/winter-day.js'
import {SNOW} from '../../render/materials.js'
import {particles} from '../../render/particles.js'
import {cornerSun} from '../../render/sun-at.js'
import {mainsAt} from '../../render/mains.js'

/** Breath, falling sand, sand lying on the rail, snow thrown by a plough, sparks, and lumps of snow that fall off a roof. Only Ultra has the last. */
export type Puff='breath'|'grain'|'trail'|'spray'|'dust'|'spark'|'steam'|'lump'
/** Where steam comes from. */
export type Steam='door'|'skin'|'flue'
const kinds:readonly Puff[]=['breath','grain','trail','spray','dust','spark','steam','lump']

/** How much of its light at night a puff keeps in a street without current. */
const BY_STARS=.09
/** White snow in the shade under a clear sky, beside the same in the sun. */
const SHADE=vec3(.66,.74,.88)
/** Everything small that drifts, falls or fades in winter. */
export const createPuffs=()=>particles('Hengitys ja hiekka',kinds,640,u=>{
  const one=float(1)
  const at=varyingProperty('vec2','puffAt'),own=varyingProperty('vec2','puffOwn')
  const alpha=varyingProperty('float','puffAlpha'),kind=varyingProperty('float','puffKind'),sunny=varyingProperty('float','puffSunny'),lamplit=varyingProperty('float','puffLamplit')
  const material=new NodeMaterial()
  Object.assign(material,{name:'Puffs',transparent:true,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,forceSinglePass:true})
  material.vertexNode=Fn(()=>{
    const born=attribute<'vec4'>('born','vec4'),motion=attribute<'vec4'>('motion','vec4'),look=attribute<'vec4'>('look','vec4')
    const corner=positionGeometry,age=u.tm.sub(born.w).toVar(),life=motion.w,f=clamp(age.div(max(life,.0001)),0,1).toVar()
    const lies=look.z.equal(2),falls=cleared?among(look.z,1,3,5,7):among(look.z,1,3,5),place=vec4(2,2,2,1).toVar()
    // Far from the middle of the city these numbers grow too large for the noise, and it comes out as nothing.
    const seat=born.xz.mul(3).add(born.w)
    own.assign(cleared?fract(seat.div(32)).mul(32):seat)
    kind.assign(look.z)
    at.assign(corner.xy.mul(2))
    // A lump stays whole until it bursts.
    const fades=select(lies,one.sub(smoothstep(.7,1,f)),smoothstep(0,.08,f).mul(one.sub(f)).mul(one.sub(f.mul(.4))))
    alpha.assign(look.w.mul(cleared?select(look.z.equal(7),one.sub(smoothstep(.94,1,f)),fades):fades))
    If(age.greaterThanEqual(0).and(age.lessThan(life)),()=>{
      // Air stops a puff within half a metre. Sand and snow just fall.
      const p=born.xyz.add(motion.xyz.mul(select(falls,age,one.sub(exp(age.mul(-2.2))).div(2.2)))).toVar()
      p.y.subAssign(select(falls,age.mul(age).mul(4.9),float(0)))
      const size=mix(look.x,look.y,sqrt(f)).toVar(),view=vec4(0).toVar()
      If(lies,()=>{
        const d=normalize(motion.xz).toVar()
        p.xz.addAssign(d.mul(corner.x).mul(size).mul(3.4).add(vec2(d.y.negate(),d.x).mul(corner.y).mul(size)))
        view.assign(cameraViewMatrix.mul(vec4(p,1)))
      }).Else(()=>{
        view.assign(cameraViewMatrix.mul(vec4(p,1)))
        view.xy.addAssign(corner.xy.mul(size))
      })
      sunny.assign(cornerSun(view,born.y.sub(.1)))
      lamplit.assign(mix(1,mix(BY_STARS,1,mainsAt(born.xz)),u.night))
      place.assign(cameraProjectionMatrix.mul(view))
    })
    return place
  })()
  const hash=(p:Node<'vec2'>)=>fract(sin(dot(p,vec2(41.3,289.1))).mul(4758.5))
  const wisp=Fn(([p]:[Node<'vec2'>])=>{
    const i=floor(p).toVar(),s=p.sub(i).toVar(),f=s.mul(s).mul(float(3).sub(s.mul(2))).toVar()
    return mix(mix(hash(i),hash(i.add(vec2(1,0))),f.x),mix(hash(i.add(vec2(0,1))),hash(i.add(vec2(1,1))),f.x),f.y)
  }) as unknown as (p:Node<'vec2'>)=>Node<'float'>
  material.fragmentNode=Fn(()=>{
    const r=dot(at,at).toVar(),round=cleared?one.sub(r).max(0).toVar():one,look=vec4(0).toVar()
    // Torn edges keep a puff from reading as a ball.
    const steams=cleared?kind.greaterThan(5.5).and(kind.lessThan(6.5)):kind.greaterThan(5.5)
    If(steams.or(kind.lessThan(.5)).or(kind.greaterThan(2.5).and(kind.lessThan(4.5))),()=>{
      r.addAssign(wisp(at.mul(1.7).add(own)).sub(.35).mul(.9).add(wisp(at.mul(4.3).add(own.yx)).sub(.5).mul(.4)))
    })
    // A lump has corners.
    if(cleared)If(kind.greaterThan(6.5),()=>{
      r.addAssign(wisp(at.mul(1.6).add(own)).sub(.3).mul(1.15))
    })
    r.greaterThan(1).discard()
    const flies=(rest:()=>void)=>cleared?If(kind.greaterThan(6.5),()=>{
      // It is dark below.
      look.assign(vec4(vec3(...SNOW).mul(at.y.mul(.3).add(.72)).mul(mix(vec3(1),vec3(.25,.28,.34),u.night)).mul(lamplit),alpha.mul(smoothstep(0,.12,round))))
    }).Else(rest):rest()
    flies(()=>{If(kind.greaterThan(5.5),()=>{
      const soft=one.sub(max(r,0))
      const door=alpha.mul(.74).add(.26)
      look.assign(vec4(mix(vec3(.94,.94,.96),vec3(1,.91,.76),door).mul(lamplit),alpha.mul(soft).mul(soft)))
    }).ElseIf(kind.greaterThan(4.5),()=>{
      look.assign(vec4(mix(vec3(1,.86,.5),vec3(1,.36,.05),one.sub(alpha)),smoothstep(0,.3,alpha)))
    }).Else(()=>{
      const sandy=kind.greaterThan(.5).and(kind.lessThan(2.5)).or(kind.greaterThan(3.5)),soft=one.sub(max(r,0)).toVar()
      look.assign(vec4(select(sandy,vec3(.52,.38,.21),vec3(.80,.85,.91)).mul(mix(1,.34,u.night)).mul(lamplit),
        alpha.mul(select(kind.greaterThan(.5).and(kind.lessThan(1.5)),one,soft.mul(soft)))))
    })})
    // Snow, sand and breath in the shade are as blue as the snow there. A spark shines by itself, and steam from a door in the light of the hall.
    if(cleared)look.rgb.mulAssign(select(kind.greaterThan(4.5).and(kind.lessThan(6.5)),vec3(1),mix(SHADE,vec3(1),sunny)))
    return look
  })()
  return material
})
export type Puffs=ReturnType<typeof createPuffs>
