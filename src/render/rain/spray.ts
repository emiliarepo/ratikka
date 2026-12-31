import * as T from 'three'
import {NodeMaterial,type Node,type TextureNode} from 'three/webgpu'
import {Fn,If,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,clamp,cos,dot,exp,float,floor,fract,length,max,min,mix,normalize,positionGeometry,screenUV,select,sin,smoothstep,sqrt,texture,
  varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import type {Lamplight} from '../gpu/lamplight.js'
import {pair} from '../gpu/nodes.js'
import {look,pictureNode} from '../gpu/passes.js'
import {particles} from '../particles.js'
import type {Over} from '../showers.js'
import {storm} from '../storm.js'
import {cornerSun,shadeOf} from '../sun-at.js'
import type {Sky} from '../weather.js'
import {airDrift} from './air.js'

type F=Node<'float'>
type V2=Node<'vec2'>
/** Water off a wheel, and the grey veil in the wake of a vehicle. */
export type Cloud='fan'|'veil'
const kinds:readonly Cloud[]=['fan','veil'],COUNT=2200
/** The share of the wind that a cloud between houses and wheels takes on. */
const TAKES=.55

/** Clouds of fine water behind wheels. Each is a soft body of drops with a depth of its own, so that whatever stands in it comes out of it slowly.
 * They are drawn at half the size of the screen, for dozens may lie behind each other. */
export function createSpray({u}:Pick<Sky,'u'>,over:Over,lamps?:Lamplight){
  const at=varyingProperty('vec2','sprayAt'),own=varyingProperty('float','sprayOwn'),thick=varyingProperty('float','sprayThick'),spent=varyingProperty('float','spraySpent')
  const ahead=varyingProperty('float','sprayAhead'),deep=varyingProperty('float','sprayDeep'),light=varyingProperty('vec3','sprayLight'),fine=varyingProperty('float','sprayFine'),one=float(1)
  const pool=particles('Vesipilvi',kinds,COUNT,time=>{
    const material=new NodeMaterial()
    Object.assign(material,{name:'Spray',transparent:true,depthTest:false,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,forceSinglePass:true,
      blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor})
    material.vertexNode=Fn(()=>{
      const born=attribute<'vec4'>('born','vec4'),motion=attribute<'vec4'>('motion','vec4'),shape=attribute<'vec4'>('look','vec4'),corner=positionGeometry
      const age=time.tm.sub(born.w).toVar(),life=motion.w,f=clamp(age.div(max(life,.0001)),0,1).toVar(),place=vec4(2,2,2,1).toVar()
      If(age.greaterThanEqual(0).and(age.lessThan(life)),()=>{
        const veil=shape.z.equal(1),drag=select(veil,.75,1.7).toVar(),slowed=exp(age.mul(drag).negate()).toVar()
        const p=born.xyz.add(motion.xyz.mul(one.sub(slowed)).div(drag)).toVar()
        // Mist off a street is coarse and settles within seconds.
        p.y.subAssign(age.mul(age).mul(.12))
        p.xz.addAssign(airDrift.mul(TAKES))
        own.assign(fract(born.w.mul(5.3).add(motion.x.mul(7.31)).add(motion.y.mul(31.7))))
        spent.assign(f)
        fine.assign(select(veil,0,1))
        const size=mix(shape.x,shape.y,sqrt(f)).toVar(),mv=cameraViewMatrix.mul(vec4(p,1)).toVar()
        ahead.assign(mv.z.negate())
        deep.assign(size.mul(.42))
        // Drops that leave a wheel together draw streaks behind each other. In the air they lose their way.
        const way=cameraViewMatrix.mul(vec4(motion.x,motion.y.mul(slowed),motion.z,0)).xyz.toVar(),flat=length(way.xy).toVar()
        const along=mix(vec2(cos(own.mul(6.28)),sin(own.mul(6.28))),way.xy.div(max(flat,.001)),smoothstep(.05,.5,flat.div(length(way).max(.001)))).normalize().toVar()
        const drawn=select(veil,1.15,slowed.mul(1.5).mul(flat.div(length(way).max(.001))).add(1)).toVar()
        at.assign(corner.xy.mul(2))
        mv.xy.addAssign(along.mul(corner.y).mul(drawn).add(vec2(along.y.negate(),along.x).mul(corner.x)).mul(size))
        // It comes at once and thins as it spreads. Right before the eye it would only be a flash of grey.
        // A cloudburst beats most of it down again.
        thick.assign(shape.w.mul(smoothstep(0,.07,f)).mul(one.sub(f)).mul(one.sub(f.mul(.55))).mul(smoothstep(1,5,ahead)).mul(u.night.mul(.4).oneMinus()).mul(storm.pour.mul(.88).oneMinus()))
        const sight=normalize(p.sub(cameraPosition)).toVar(),sky=mix(u.skyMid,u.horizon,.45)
        // The open sky lights it from above, and the street below is dark.
        const sunny=cornerSun(mv,born.y).toVar()
        light.assign(mix(shadeOf(u),sky,sunny).mul(mix(.78,1.02,smoothstep(0,1.3,p.y.sub(born.y).add(.25)))))
        light.addAssign(u.sunlight.mul(sunny).mul(u.sunBright).mul(max(0,dot(sight,u.sunDir)).pow(7)).mul(1.1))
        if(lamps)If(u.night.greaterThan(.02),()=>{
          const lit=vec3(0).toVar()
          lamps.around(p,(source,glow)=>{
            const delta=source.xyz.sub(p).toVar(),d=dot(delta,delta).toVar(),reach=floor(source.w).div(16),share=max(0,one.sub(d.div(reach.mul(reach))))
            // Water throws light onwards: a headlamp behind it makes all of it shine.
            const onwards=smoothstep(-.2,.98,dot(delta,sight).div(d.sqrt().max(.01))).pow(3).mul(2.4).add(.22)
            lit.addAssign(glow.rgb.mul(share.mul(share)).div(d.add(5)).mul(onwards).mul(select(glow.w.greaterThan(0),.06,1)))
          })
          // A cloud right before a lamp stays darker than paper. Many lie behind each other, and together they would be a white wall.
          lit.mulAssign(2.2)
          light.addAssign(lit.div(max(lit.x,lit.y,lit.z).mul(2.4).add(1)).mul(u.night))
        })
        place.assign(cameraProjectionMatrix.mul(mv))
      })
      return place
    })()
    const grains=texture(u.grains.value),grain=(p:V2)=>grains.sample(p.div(256)).level(float(0)) as unknown as Node<'vec4'>
    material.fragmentNode=Fn(()=>{
      const r=dot(at,at).toVar()
      r.greaterThan(1).discard()
      const body=one.sub(r).toVar(),lot=own.mul(vec2(97,61)).toVar()
      // Torn in long shreds along its way, and in finer ones the longer it hangs.
      const broad=grain(at.mul(vec2(2.3,1.1)).add(lot)).toVar(),shred=grain(at.mul(mix(vec2(4.6,3.4),vec2(8.5,2.3),fine)).add(broad.xy.sub(.5).mul(1.4)).add(lot.yx)).toVar(),thread=grain(at.mul(mix(vec2(11,9),vec2(23,5),fine)).add(lot.mul(3))).x
      const torn=broad.x.mul(.45).add(shred.y.mul(.36)).add(thread.mul(.19)).toVar()
      const water=body.mul(sqrt(body)).mul(smoothstep(spent.mul(.24).add(.12),.8,torn)).toVar()
      // Only what lies before the things of the street counts. A cloud that reaches into a wall or the road ends there softly.
      const half=deep.mul(sqrt(body)).max(.02).toVar(),seen=clamp(over.rest(ahead).add(half).div(half.mul(2)),0,1)
      const cover=one.sub(exp(thick.mul(water).mul(seen).mul(-2.6))).toVar()
      return vec4(light.mul(cover),cover)
    })()
    return material
  })
  over.veil.add(pool.mesh)
  /** 1 while the pictures that it is drawn into exist. */
  let live=false
  return {
    mesh:pool.mesh,
    get live(){return live},
    /** Start a cloud at a clock time: from where, how fast in each direction, for how many seconds, from how many metres across to how many, and how dense. */
    add(kind:Cloud,clock:number,x:number,y:number,z:number,vx:number,vy:number,vz:number,life:number,from:number,to:number,density:number){
      pool.add(kind,clock,x-airDrift.value.x*TAKES,y,z-airDrift.value.y*TAKES,vx,vy,vz,life,from,to,density)
    },
    update(clock:number,night:number,wanted:boolean){
      live=wanted
      if(wanted)pool.update(clock,night)
      else pool.mesh.visible=false
    },
    clear(){pool.clear()},
    dispose(){pool.dispose()}
  }
}
export type Spray=ReturnType<typeof createSpray>

/** Lays the half-sized picture of the clouds under the drops. A point of the screen takes from the points around it that look as far as it does, or
 * the edge of a car would get steps. */
export function createLaying(map:T.Texture,rangeAt:(uv:V2)=>F){
  const size=pair(1,1),from:TextureNode=pictureNode(map),material=new NodeMaterial()
  Object.assign(material,{name:'Spray over the city',transparent:true,depthTest:false,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,vertexNode:vec4(positionGeometry.xy.mul(2),0,1)})
  material.fragmentNode=Fn(()=>{
    const uv=vec2(screenUV.x,screenUV.y.oneMinus()).toVar(),z=rangeAt(uv).toVar(),at=uv.mul(size).sub(.5).toVar(),base=floor(at).toVar(),f=at.sub(base).toVar(),sum=vec4(0).toVar(),all=float(0).toVar()
    for(const [x,y] of [[0,0],[1,0],[0,1],[1,1]]){
      const q=base.add(vec2(x,y)).add(.5).div(size).toVar(),off=min(rangeAt(q),200).sub(min(z,200)).div(z.mul(.06).add(.1)).toVar()
      const w=(x?f.x:one(f.x)).mul(y?f.y:one(f.y)).add(.002).div(off.mul(off).add(1)).toVar()
      sum.addAssign(look(from,q).mul(w))
      all.addAssign(w)
    }
    return sum.div(all)
  })()
  const mesh=new T.Mesh(new T.PlaneGeometry(1,1),material)
  Object.assign(mesh,{name:'Spray over the city',frustumCulled:false,matrixAutoUpdate:false,visible:false,renderOrder:-1})
  return {mesh,size,dispose(){mesh.geometry.dispose();material.dispose()}}
}
const one=(x:F)=>x.oneMinus()
