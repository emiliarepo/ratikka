import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,clamp,dot,exp,float,floor,fract,length,max,mix,normalize,positionGeometry,select,sin,smoothstep,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {particles} from '../../render/particles.js'
import {dryRooms,listed,within} from '../../render/dry.js'
import {number} from '../../render/gpu/nodes.js'
import type {Cabin} from '../../render/optics/cinema.js'
import type {Display} from '../../render/gpu/display.js'
import {glint} from '../../render/glint.js'
import type {Over} from '../../render/showers.js'
import {sunAt,shadeOf} from '../../render/sun-at.js'
import type {Sky} from '../../render/weather.js'

/** What a wire lets go of when a wave runs through it: pieces of the crust of snow, the powder that comes off with them, and drops of rain. */
const kinds=['crust','flour','drop'] as const
/** Metres ahead of a shoe in which the wire lets go, pieces a second there, and metres from the eye. */
const AHEAD=24,EACH=16,REACH=60
interface Shoe {x:number;y:number;z:number;east:number;south:number;moves:number}

export function createCrumbs({u}:Pick<Sky,'u'>,over:Over,lamps?:Display['lamps']){
  const at=varyingProperty('vec2','crumbAt'),alpha=varyingProperty('float','crumbAlpha'),kind=varyingProperty('float','crumbKind'),ahead=varyingProperty('float','crumbAhead'),own=varyingProperty('float','crumbOwn'),sunny=varyingProperty('float','crumbSunny'),one=float(1),lit=varyingProperty('vec3','crumbLit')
  // The wire hangs over the roof of the tram that shakes it. What falls there stays on the roof.
  const rooms=dryRooms(),floors=listed(rooms.a),ways=listed(rooms.b),bodies=number()
  const pool=particles('Langalta putoava',kinds,3200,time=>{
    const material=new NodeMaterial()
    Object.assign(material,{name:'Crumbs',transparent:true,depthTest:false,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,forceSinglePass:true})
    material.vertexNode=Fn(()=>{
      const born=attribute<'vec4'>('born','vec4'),motion=attribute<'vec4'>('motion','vec4'),look=attribute<'vec4'>('look','vec4'),corner=positionGeometry
      const age=time.tm.sub(born.w).toVar(),life=motion.w,f=clamp(age.div(max(life,.0001)),0,1).toVar(),place=vec4(2,2,2,1).toVar()
      If(age.greaterThanEqual(0).and(age.lessThan(life)),()=>{
        kind.assign(look.z)
        const airy=look.z.equal(1),fast=select(airy,.7,select(look.z.equal(0),7,9)).toVar(),fallen=fast.mul(age.sub(one.sub(exp(age.mul(-9.8).div(fast))).mul(fast).div(9.8)))
        const p=born.xyz.add(motion.xyz.mul(age)).sub(vec3(0,fallen,0)).toVar(),mv=cameraViewMatrix.mul(vec4(p,1)).toVar(),z=mv.z.negate().toVar()
        const size=mix(look.x,look.y,f).toVar(),wide=max(size,z.mul(.0011)).toVar(),/** A drop falls so fast that the eye sees a streak. */long=select(look.z.equal(2),max(wide.mul(3.5),fast.mul(age.mul(1.1).min(1)).mul(.018)),wide)
        ahead.assign(z)
        sunny.assign(sunAt(p))
        own.assign(fract(born.x.mul(7.3).add(born.w.mul(5.1))))
        at.assign(corner.xy.mul(2))
        alpha.assign(look.w.mul(size.div(wide)).mul(select(airy,one.sub(f).mul(smoothstep(0,.1,f)),1)).mul(within(floors,ways,bodies,p).oneMinus()))
        lit.assign(vec3(0))
        if(lamps)If(u.night.greaterThan(.02),()=>{
          const sight=normalize(p.sub(cameraPosition)).toVar()
          lamps.around(p,(source,glow)=>{
            const delta=source.xyz.sub(p).toVar(),d=dot(delta,delta).toVar(),reach=floor(source.w).div(16),share=max(0,one.sub(d.div(reach.mul(reach))))
            // A drop flashes before a lamp. Snow shows its light from every side.
            const onwards=mix(.8,smoothstep(.1,.98,dot(delta,sight).div(d.sqrt().max(.01))).mul(1.7).add(.3),select(look.z.equal(2),1,0))
            lit.addAssign(glow.rgb.mul(share.mul(share)).div(d.add(6)).mul(onwards).mul(select(glow.w.greaterThan(0),.06,1)))
          })
          lit.assign(glint(lit.mul(3),select(look.z.equal(2),.7,1)).mul(u.night))
        })
        mv.xy.addAssign(corner.xy.mul(vec2(wide,long)))
        place.assign(cameraProjectionMatrix.mul(mv))
      })
      return place
    })()
    material.fragmentNode=Fn(()=>{
      const r=length(at).toVar(),turn=at.x.mul(own.mul(5).add(2)).add(at.y.mul(4)).add(own.mul(40)),air=mix(u.skyMid,u.horizon,.45) as unknown as Node<'vec3'>
      const lump=smoothstep(.95,.7,r.add(sin(turn).mul(.16))),soft=max(0,one.sub(dot(at,at))).pow2()
      // Between the corners the kind is off by a hair, and then a puff of powder would get the hard edge of a piece of crust.
      const flour=kind.sub(1).abs().lessThan(.5),drop=kind.greaterThan(1.5)
      const shape=select(flour,soft,lump),tone=select(drop,1.05,at.y.mul(.16).add(1.05))
      return vec4(mix(shadeOf(u).mul(tone),air.mul(tone).add(u.sunlight.mul(u.sunBright).mul(select(drop,.1,.5))),sunny).add(lit),alpha.mul(shape).mul(over.clear(ahead)))
    })()
    return material
  })
  over.scene.add(pool.mesh)
  const rand=Math.random
  return {
    /** Whatever else falls in the same way, from a bough. */
    add:pool.add,
    /** `crust` says how much snow the wires carry, and `wet` how many drops. */
    update(clock:number,step:number,night:number,eye:T.Vector3,shoes:Iterable<Readonly<Shoe>>,crust:number,wet:number,/** The vehicles around, and the cab or saloon that the eye is in. */vehicles:Iterable<T.Object3D>=[],cabin?:Cabin|null){
      bodies.value=rooms.collect(vehicles,eye,REACH,cabin)
      if(step>0&&step<.5&&crust+wet>.05)for(const {x,y,z,east,south,moves} of shoes){
        if(Math.hypot(x-eye.x,z-eye.z)>REACH+AHEAD)continue
        for(let n=Math.floor(step*moves*EACH*(crust>0?crust:wet*2)+rand());n>0;n--){
          const far=AHEAD*rand()*rand()+.6,px=x+east*far,pz=z+south*far,slow=()=>(rand()-.5)*.35,when=clock-step*rand()
          if(crust>0){
            // A piece as long as a finger, or a whole string of them, and its flour hangs behind.
            for(let k=1+Math.floor(rand()*rand()*6);k>0;k--)
              pool.add('crust',when,px+east*k*.05,y+.03,pz+south*k*.05,slow(),-.1*rand(),slow(),1.15,.02+.035*rand(),.02,.95)
            pool.add('flour',when,px,y-.05,pz,slow(),0,slow(),1.6+rand(),.08,.55,.4)
          }else pool.add('drop',when,px,y-.01,pz,0,0,0,1.05,.007+.004*rand(),.008,.7)
        }
      }
      pool.update(clock,night)
    },
    clear(){pool.clear()},
    dispose(){pool.dispose()}
  }
}
