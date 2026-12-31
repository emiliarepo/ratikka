import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,dot,float,floor,fract,length,max,mix,normalize,positionGeometry,select,smoothstep,texture,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import type {Pose} from '../../core/route.js'
import type {CarSpec} from '../../core/suspension.js'
import type {Lamplight} from '../../render/gpu/lamplight.js'
import {glint} from '../../render/glint.js'
import {particles} from '../../render/particles.js'
import type {Over} from '../../render/showers.js'
import {sunAt,shadeOf} from '../../render/sun-at.js'
import type {Sky} from '../../render/weather.js'
import type {Tram} from '../winter/wake.js'

/** The middle of the groove, in metres from the axis of the track. A flange fills it, so the water in there has to go. */
const GROOVE=.478
/** Drops from a metre of one groove below the first wheel, and what is left of the water for each wheel after it. */
const EACH=22,LEFT=.42,LEAST=.12
/** Torn sheets of water from the same metre. They give the jets a body, and the drops fly out of them. */
const SHEETS=5
/** Metres from the eye within which the water is seen, and those ahead of the first wheel in which it wells up. */
const REACH=42,AHEAD=5
/** Below this much wetness the grooves have run dry. */
const DRY=.22
const G=9.81

/** The wheelsets of a tram in metres ahead of its middle. */
export interface Wheeled extends Omit<Tram,'train'>{readonly train:Tram['train']&{readonly springs?:{readonly car:{readonly spec:Pick<CarSpec,'bogies'|'axle'>}}}}
/** A drop, or a sheet that tears within a fifth of a second. */
export type Water='drop'|'sheet'
type Put=(kind:Water,when:number,x:number,y:number,z:number,vx:number,vy:number,vz:number,life:number,size:number,alpha:number)=>void
interface Line {pose(s:number,lateral:number,out:Pose):Pose}

/** Water that the flanges press out of the grooves of the rails: short jets that stay below the knee, along the rail and a little to its sides.
 * The first wheel finds the groove full, and the ones behind it only what has run back. */
export function presser(routes:Readonly<Record<string,Line>>,rand=Math.random){
  const pose={} as Pose
  /** `paved` says whether the rails lie in paving there. In grass there is no groove. */
  return (clock:number,step:number,wet:number,pours:number,eye:{x:number;y:number;z:number},trams:Iterable<Wheeled>,paved:(x:number,z:number)=>boolean,put:Put)=>{
    if(!(step>0&&step<.5)||wet<DRY)return
    const full=Math.min(1,(wet-DRY)/(1-DRY)*(.55+.45*pours)+.1)
    for(const {entry:{key,s,speed},train:{springs}} of trams){
      const route=routes[key],v=Math.abs(speed),wheels=springs?.car.spec
      if(!route||!wheels||v<1.5)continue
      const way=Math.sign(speed),power=Math.min(1,v/11)
      let share=1
      for(const at of wheels.bogies)for(const end of [wheels.axle,-wheels.axle]){
        const lies=share
        share=Math.max(LEAST,share*LEFT)
        // Bogies are listed from the front, and the front is where it goes.
        const {x,y,z,tx,tz}=route.pose(s+way*(at+end),0,pose)
        if(Math.hypot(x-eye.x,z-eye.z)>REACH||Math.abs(y-eye.y)>8||!paved(x,z))continue
        const ex=tx*way,ez=tz*way
        for(const side of [-GROOVE,GROOVE]){
          for(let n=Math.floor(v*step*EACH*lies*full+rand());n>0;n--){
            const back=rand()*step,up=.3+(.35+.75*power)*rand()*rand()+.25*power*rand(),out=(rand()-.5)*(.5+.9*power)+Math.sign(side)*.12,on=v*(.35+.75*rand()),off=v*back
            put('drop',clock-back,x-ex*off-ez*side,y+.004,z-ez*off+ex*side,ex*on-ez*out,up,ez*on+ex*out,2*up/G,.005+.009*rand()*rand(),.9)
          }
          for(let n=Math.floor(v*step*SHEETS*lies*full+rand());n>0;n--){
            const back=rand()*step,on=v*(.45+.4*rand()),out=(rand()-.5)*.5+Math.sign(side)*.2,off=v*back+.15*rand()
            put('sheet',clock-back,x-ex*off-ez*side,y+.02,z-ez*off+ex*side,ex*on-ez*out,.25+.35*power*rand(),ez*on+ex*out,.13+.1*rand(),.09+.09*power*rand(),.42+.3*rand())
          }
          if(lies<1)continue
          // Ahead of the first wheel it runs along the groove and wells over.
          for(let n=Math.floor(v*step*EACH*1.4*full+rand());n>0;n--){
            const far=AHEAD*rand()*rand()+.25,up=(.18+.3*rand())*(1-far/AHEAD*.6),out=(rand()-.5)*.25
            put('drop',clock-rand()*step,x+ex*far-ez*side,y+.002,z+ez*far+ex*side,ex*v*.25-ez*out,up,ez*v*.25+ex*out,2*up/G,.005+.005*rand(),.8)
          }
        }
      }
    }
  }
}

export function createGroove({u}:Pick<Sky,'u'>,over:Over,routes:Readonly<Record<string,Line>>,lamps?:Lamplight){
  const at=varyingProperty('vec2','grooveAt'),alpha=varyingProperty('float','grooveAlpha'),ahead=varyingProperty('float','grooveAhead'),slim=varyingProperty('float','grooveSlim'),kind=varyingProperty('float','grooveKind'),own=varyingProperty('float','grooveOwn'),spent=varyingProperty('float','grooveSpent'),high=varyingProperty('float','grooveHigh'),sunny=varyingProperty('float','grooveSunny'),lit=varyingProperty('vec3','grooveLit'),one=float(1)
  const grains=texture(u.grains.value)
  const pool=particles('Uravesi',['drop','sheet'],900,time=>{
    const material=new NodeMaterial()
    Object.assign(material,{name:'Water of the grooves',transparent:true,depthTest:false,depthWrite:false,fog:false,lights:false,side:T.DoubleSide,forceSinglePass:true})
    material.vertexNode=Fn(()=>{
      const born=attribute<'vec4'>('born','vec4'),motion=attribute<'vec4'>('motion','vec4'),look=attribute<'vec4'>('look','vec4'),corner=positionGeometry
      const age=time.tm.sub(born.w).toVar(),place=vec4(2,2,2,1).toVar()
      If(age.greaterThanEqual(0).and(age.lessThan(motion.w)),()=>{
        const p=born.xyz.add(motion.xyz.mul(age)).sub(vec3(0,age.mul(age).mul(G/2),0)).toVar(),mv=cameraViewMatrix.mul(vec4(p,1)).toVar(),z=mv.z.negate().toVar()
        // A drop is a streak along its way.
        const way=cameraViewMatrix.mul(vec4(motion.x,motion.y.sub(age.mul(G)),motion.z,0)).xy.mul(.012).toVar(),long=length(way).toVar(),along=way.div(max(long,.0001)).toVar()
        const sheet=look.z.greaterThan(.5).toVar(),f=age.div(motion.w).toVar(),size=select(sheet,look.x.mul(f.add(.6)),look.x).toVar(),wide=max(size,z.mul(.0014)).toVar()
        kind.assign(look.z)
        spent.assign(f)
        own.assign(fract(born.x.mul(7.31).add(born.z.mul(3.17)).add(born.w.mul(5.3))))
        // A sheet is drawn out along the rail, and never as thin as a line.
        long.assign(select(sheet,long.min(size.mul(1.6)),long))
        at.assign(corner.xy.mul(2))
        ahead.assign(z)
        alpha.assign(look.w.mul(size.div(wide)))
        slim.assign(wide.div(long.add(wide)))
        const off=along.mul(corner.y).mul(long.add(wide)).add(vec2(along.y.negate(),along.x).mul(corner.x).mul(wide)).toVar()
        mv.xy.addAssign(off)
        sunny.assign(sunAt(p.add(vec3(0,.1,0))))
        high.assign(p.y.add(off.y).sub(born.y))
        lit.assign(vec3(0))
        if(lamps)If(u.night.greaterThan(.02),()=>{
          const sight=normalize(p.sub(cameraPosition)).toVar()
          lamps.around(p,(source,glow)=>{
            const delta=source.xyz.sub(p).toVar(),d=dot(delta,delta).toVar(),reach=floor(source.w).div(16),share=max(0,one.sub(d.div(reach.mul(reach))))
            // Water throws light onwards, so it shines before a lamp and stays dark beside one.
            const onwards=smoothstep(.1,.98,dot(delta,sight).div(d.sqrt().max(.01))).mul(1.7).add(.3)
            lit.addAssign(glow.rgb.mul(share.mul(share)).div(d.add(6)).mul(onwards).mul(glow.w.greaterThan(0).select(.06,1)))
          })
          lit.assign(glint(lit.mul(3),.7).mul(u.night))
        })
        place.assign(cameraProjectionMatrix.mul(mv))
      })
      return place
    })()
    material.fragmentNode=Fn(()=>{
      const end=vec2(at.x,max(0,at.y.abs().sub(one).add(slim)).div(max(slim,.001))),air=mix(u.skyMid,u.horizon,.4) as unknown as Node<'vec3'>
      const body=one.sub(dot(at,at)).max(0).toVar(),torn=grains.sample(at.mul(vec2(.05,.018)).add(own.mul(vec2(.97,.61)))).level(float(0)).x as unknown as Node<'float'>
      const sheet=body.sqrt().mul(smoothstep(spent.mul(.3).add(.36),spent.mul(.3).add(.52),torn)).mul(smoothstep(-.03,.015,high)).mul(one.sub(spent.mul(spent)))
      return vec4(mix(shadeOf(u),air.mul(1.05).add(u.sunlight.mul(u.sunBright).mul(.12)),sunny).add(lit),alpha.mul(select(kind.greaterThan(.5),sheet,one.sub(smoothstep(.35,1,length(end))))).mul(over.clear(ahead)))
    })()
    return material
  })
  over.scene.add(pool.mesh)
  const press=presser(routes)
  return {
    update(clock:number,step:number,night:number,eye:T.Vector3,trams:Iterable<Wheeled>,wet:number,pours:number,paved:(x:number,z:number)=>boolean){
      press(clock,step,wet,pours,eye,trams,paved,(kind,when,x,y,z,vx,vy,vz,life,size,alpha)=>{pool.add(kind,when,x,y,z,vx,vy,vz,life,size,size,alpha)})
      pool.update(clock,night)
    },
    clear(){pool.clear()},
    dispose(){pool.dispose()}
  }
}
