import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,clamp,cos,dot,exp,float,floor,fract,max,min,mix,normalize,positionGeometry,select,sin,smoothstep,sqrt,texture,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {particles} from '../../render/particles.js'
import type {Lamplight} from '../../render/gpu/lamplight.js'
import {glint} from '../../render/glint.js'
import type {Over} from '../../render/showers.js'
import type {Passer} from '../../render/stir/air.js'
import {cornerSun,shadeOf} from '../../render/sun-at.js'
import {cleared} from '../../render/winter-day.js'
import type {Sky} from '../../render/weather.js'

type F=Node<'float'>
type V2=Node<'vec2'>
/** Loose snow that rolls low out from under a vehicle, that which the wake lifts, dust off a dry street in spring, and on Ultra what comes down
 * from trees, roofs and wires. */
const kinds=['roll','drift','dust','veil'] as const,COUNT=1800
/** Metres between two clouds behind a tram, and metres from the eye within which any rise. */
const APART=.17,REACH=95

/** Powder behind a tram: soft bodies of the finest snow that boil up in its wake, hang over the street and sink to the kerb. */
export function createPowder({u}:Pick<Sky,'u'>,over:Over,lamps?:Lamplight){
  const at=varyingProperty('vec2','powderAt'),own=varyingProperty('float','powderOwn'),thick=varyingProperty('float','powderThick'),spent=varyingProperty('float','powderSpent')
  const ahead=varyingProperty('float','powderAhead'),deep=varyingProperty('float','powderDeep'),light=varyingProperty('vec3','powderLight'),high=varyingProperty('float','powderHigh'),one=float(1)
  const pool=particles('Pöllyävä lumi',kinds,COUNT,time=>{
    const material=new NodeMaterial()
    Object.assign(material,{name:'Powder',transparent:true,depthTest:false,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,forceSinglePass:true,
      blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor})
    material.vertexNode=Fn(()=>{
      const born=attribute<'vec4'>('born','vec4'),motion=attribute<'vec4'>('motion','vec4'),shape=attribute<'vec4'>('look','vec4'),corner=positionGeometry
      const age=time.tm.sub(born.w).toVar(),life=motion.w,f=clamp(age.div(max(life,.0001)),0,1).toVar(),place=vec4(2,2,2,1).toVar()
      If(age.greaterThanEqual(0).and(age.lessThan(life)),()=>{
        const slowed=exp(age.mul(-1.15)).toVar(),p=born.xyz.add(motion.xyz.mul(one.sub(slowed)).div(1.15)).toVar(),lot=fract(born.w.mul(5.3).add(motion.x.mul(7.31)).add(motion.y.mul(31.7))).toVar()
        // Eddies as long as the tram is wide roll it over, slower and slower.
        const roll=age.mul(2.6).mul(slowed.mul(.6).add(.4)).add(lot.mul(6.28)).toVar(),wide=min(age,1.6).mul(.34).toVar()
        const free=cleared?shape.z.greaterThan(2.5):undefined
        // A veil only sinks.
        p.addAssign(vec3(cos(roll),sin(roll).mul(.55).add(free?select(free,-.2,.3):.3),sin(roll.mul(.8).add(1))).mul(wide))
        p.y.subAssign(max(age.sub(1.1),0).pow2().mul(.05))
        const size=mix(shape.x,shape.y,sqrt(f)).toVar(),mv=cameraViewMatrix.mul(vec4(p,1)).toVar(),turn=lot.mul(6.28).add(age.mul(lot.sub(.5)).mul(1.4)).toVar(),c=cos(turn),s=sin(turn)
        own.assign(lot)
        spent.assign(f)
        ahead.assign(mv.z.negate())
        // Thin branches stand in a veil. A hard cut at their depth would leave them black and jagged.
        deep.assign(free?select(free,size.mul(.4).max(1.6),size.mul(.4)):size.mul(.4))
        at.assign(corner.xy.mul(2))
        const off=vec2(corner.x.mul(c).sub(corner.y.mul(s)),corner.x.mul(s).add(corner.y.mul(c))).mul(size).toVar()
        // What rolls out from below is drawn out along the way of the tram, and stays low.
        const way=cameraViewMatrix.mul(vec4(motion.x,0,motion.z,0)).xy.toVar(),flat=way.div(max(way.length(),.01)).toVar(),along=dot(off,flat).toVar()
        off.assign(select(shape.z.lessThan(.5),flat.mul(along.mul(1.7)).add(off.sub(flat.mul(along)).mul(.62)),off))
        mv.xy.addAssign(off)
        // The street hides the lower half of what rises from it. A veil hangs free.
        const rises=p.y.add(off.y).sub(born.y).add(.25)
        high.assign(free?select(free,1,rises):rises)
        thick.assign(shape.w.mul(smoothstep(0,.05,f)).mul(one.sub(f).pow(1.4)).mul(smoothstep(.5,2.6,ahead)).mul(smoothstep(130,55,ahead)))
        const sight=normalize(p.sub(cameraPosition)).toVar(),dust=cleared?shape.z.equal(2):shape.z.greaterThan(1.5),sky=mix(u.skyMid,u.horizon,.5)
        // Each grain is white and lets light through, so it shines before the sun and is never darker than the snow it came from.
        // In the shade it has the light of the snow there. The warm horizon does not reach it either.
        light.assign(mix(shadeOf(u),sky.mul(1.12).add(u.sunlight.mul(u.sunBright).mul(max(0,dot(sight,u.sunDir)).pow(5).mul(1.5).add(.42))),cornerSun(mv,free?select(free,born.y.sub(20),born.y):born.y)))
        light.assign(select(dust,light.mul(vec3(.56,.48,.38)),light))
        if(lamps)If(u.night.greaterThan(.02),()=>{
          const lit=vec3(0).toVar()
          lamps.around(p,(source,glow)=>{
            const delta=source.xyz.sub(p).toVar(),d=dot(delta,delta).toVar(),reach=floor(source.w).div(16),share=max(0,one.sub(d.div(reach.mul(reach))))
            const onwards=smoothstep(-.2,.98,dot(delta,sight).div(d.sqrt().max(.01))).pow2().mul(1.6).add(.5)
            lit.addAssign(glow.rgb.mul(share.mul(share)).div(d.add(6)).mul(onwards).mul(select(glow.w.greaterThan(0),.06,1)))
          })
          light.addAssign(glint(lit.mul(2.6),.62).mul(u.night))
        })
        place.assign(cameraProjectionMatrix.mul(mv))
      })
      return place
    })()
    const grains=texture(u.grains.value),grain=(p:V2)=>grains.sample(p.div(256)).level(float(0)) as unknown as Node<'vec4'>
    material.fragmentNode=Fn(()=>{
      const r=dot(at,at).toVar()
      r.greaterThan(1).discard()
      const body=one.sub(r).toVar(),lot=own.mul(vec2(97,61)).toVar(),broad=grain(at.mul(1.5).add(lot)).toVar()
      const curl=grain(at.mul(3.4).add(broad.xy.sub(.5).mul(2.2)).add(lot.yx)).toVar(),fine=grain(at.mul(9).add(curl.xy.sub(.5).mul(2)).add(lot.mul(3))).x
      const torn=broad.x.mul(.42).add(curl.y.mul(.38)).add(fine.mul(.2)).toVar()
      const cloud=body.mul(smoothstep(spent.mul(.26).add(.2),.78,torn)).mul(smoothstep(-.05,.4,high)).toVar()
      const half=deep.mul(sqrt(body)).max(.02).toVar(),seen=clamp(over.rest(ahead).add(half).div(half.mul(2)),0,1)
      const cover=one.sub(exp(thick.mul(cloud).mul(seen).mul(-2.6))).toVar()
      // The top of each curl catches the light, and between two curls it is a shade darker.
      return vec4(light.mul(mix(.8,1.12,smoothstep(.3,.7,curl.y as unknown as F))).mul(cover),cover)
    })()
    return material
  })
  over.veil.add(pool.mesh)
  const rand=Math.random
  return {
    mesh:pool.mesh,
    /** `loose` says how much powder lies on the street, and `dry` how much dust. Both from 0 to 1. */
    update(clock:number,step:number,night:number,eye:T.Vector3,passers:readonly Passer[],ground:(x:number,z:number)=>number|undefined,loose:number,dry:number){
      if(step>0&&step<.5&&loose+dry>.02)for(const {x,z,tx,tz,half,wide,speed,bulk,nose,tail} of passers){
        const far=Math.hypot(x-eye.x,z-eye.z)
        if(far>REACH||speed<2.5)continue
        const fast=T.MathUtils.smoothstep(speed,2.5,11),y=ground(x,z)
        if(y===undefined)continue
        const some=(each:number)=>Math.floor(speed*step*bulk/each+rand())
        const put=(kind:typeof kinds[number],along:number,side:number,rise:number,follow:number,out:number,up:number,life:number,a:number,b:number,alpha:number)=>{
          const back=rand()*step,px=x-tx*speed*back+tx*along-tz*side,pz=z-tz*speed*back+tz*along+tx*side
          pool.add(kind,clock-back,px,y+rise,pz,tx*speed*follow-tz*out,up,tz*speed*follow+tx*out,life,a,b,alpha)
        }
        const kind=loose>0?'drift' as const:'dust' as const,much=loose>0?loose:dry*.4
        // It wells out from below, along both sides.
        for(let n=some(nose?.2:.3);n>0;n--){
          const side=rand()<.5?-1:1
          put(loose>0?'roll':'dust',half*(1.8*rand()-.9),side*(wide+.05+.25*rand()),.04,.2+.3*rand(),side*(.3+1.1*rand()*rand())*fast,.05+.3*rand()*rand()*fast,1.3+1.6*rand(),.45,1.2+1*fast,(.07+.13*rand())*fast*much)
        }
        if(!tail)continue
        // And boils up where the tail leaves a hole in the air.
        for(let n=some(APART);n>0;n--){
          const side=(rand()*2-1)*wide
          put(kind,-half-.2-1.2*rand(),side,.1+.35*rand(),.5-.32*rand(),side*.55+(rand()-.5)*1.7,(.2+1.6*rand()*rand())*fast,2.2+3.8*rand(),.7,2+2.2*rand()*fast,(.14+.4*rand()*rand()+.08)*fast*much)
        }
      }
      pool.update(clock,night)
    },
    /** Powder that comes down from above. */
    veil(...puff:[clock:number,x:number,y:number,z:number,vx:number,vy:number,vz:number,life:number,from:number,to:number,alpha:number]){pool.add('veil',...puff)},
    /** Powder that a front throws up. */
    fling(...puff:[clock:number,x:number,y:number,z:number,vx:number,vy:number,vz:number,life:number,from:number,to:number,alpha:number]){pool.add('drift',...puff)},
    clear(){pool.clear()},
    dispose(){pool.dispose()}
  }
}
export type Powder=ReturnType<typeof createPowder>
