import {Color,DoubleSide,DynamicDrawUsage,Group,InstancedBufferAttribute,InstancedBufferGeometry,LatheGeometry,Mesh,PlaneGeometry,Vector2,type BufferGeometry} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,abs,attribute,cameraPosition,cameraViewMatrix,cos,cross,dot,float,fwidth,max,mix,normalize,positionGeometry,positionWorld,select,sin,smoothstep,uv,varying,vec2,vec3,vec4} from 'three/tsl'
import {SheenMaterial} from '../../../render/gpu/lit.js'
import {addLamplight} from '../../../render/lamplight.js'
import type {SkyUniforms} from '../../../render/weather.js'
import {blow,wind} from '../../../render/wind.js'
import {masonryLight} from '../../buildings/facade.js'
import {FlagLots,type FlagDay,type When} from './days.js'
import {FLY,HOIST,POLE,type Mast} from './places.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
/** How many hang near the eye at most, and within how many metres. */
const ROOM=640,NEAR=260
/** Hours that the houses take to put them out and to bring them in. */
const SPREAD=.12
/** The share of houses that keep a day by decree and a customary one. */
const KEEP={official:.86,customary:.42} as const
/** Metres from the eye beyond which nobody sees a flag come or go. */
const UNSEEN=170
/** Metres from the eye within which somebody may hear one. */
const HEARD=30

const mast=attribute<'vec4'>('mast','vec4') as unknown as V4,wall=attribute<'vec3'>('wall','vec3') as unknown as V3
/** Which way the poles of a wall point. */
const along=normalize(vec3(wall.x,1,wall.y)) as V3

/** Where a point of the cloth is: `u` from the pole to the loose end and `v` from the tip of the pole down, both from 0 to 1.
 * In calm air it hangs straight down in folds. The harder it blows the higher it flies, along the wall, as the air cannot go through a house. */
function flown(u:Pick<SkyUniforms,'t'|'rain'|'snow'>){
  const wet=u.rain.mul(u.snow.oneMinus()),foot=mast.xz as unknown as V2,size=mast.w,phase=wall.z.mul(6.28)
  const blows=blow(foot).toVar(),cube=blows.mul(blows).mul(blows),fly=cube.div(cube.add(wet.mul(.4).add(.022))).toVar()
  const side=vec3(wall.y.negate(),0,wall.x),off=wind.way.x.mul(wall.x).add(wind.way.y.mul(wall.y)),run=wind.way.x.mul(side.x).add(wind.way.y.mul(side.z))
  const goes=normalize(side.mul(run).add(vec3(wall.x,0,wall.y).mul(max(off,off.mul(.12)).add(abs(run).oneMinus().mul(.4))))).toVar()
  const across=normalize(cross(goes,vec3(0,1,0))) as V3
  return (at:F,down:F)=>{
    const lift=fly.mul(1.42).add(sin(u.t.mul(1.9).add(phase)).mul(.1).mul(fly)).mul(at.mul(-.14).add(1))
    const way=vec3(0,-1,0).mul(cos(lift)).add(goes.mul(sin(lift)))
    // Waves run out to the loose end, and grow on their way. Without wind the cloth gathers in folds that stand still.
    const beat=at.mul(8.2).sub(u.t.mul(8.6)).add(phase).add(down.mul(1.1)),swell=at.mul(at.mul(-.35).add(1.35))
    const waves=sin(beat).mul(.085).add(sin(beat.mul(1.73).add(down.mul(2.4))).mul(.035)).mul(fly).mul(wet.mul(-.45).add(1)).mul(swell)
    const folds=sin(down.mul(10.5).add(phase)).mul(.055).mul(fly.oneMinus()).mul(smoothstep(0,.3,at))
    return vec3(mast.x,mast.y,mast.z).add(along.mul(float(POLE-.05).sub(down.mul(HOIST)))
      .add(way.mul(at.mul(FLY))).add(across.mul(waves)).add(side.mul(folds.mul(.7))).add(across.mul(folds.mul(.5))).mul(size)) as unknown as V3
  }
}

const WHITE=new Color(.86,.87,.88),BLUE=new Color(0x002f6c)
/** Blue cross on white: 11 units high and 18 long, with arms 3 wide and 5 units from the pole. */
function cross11by18(){
  const p=uv().mul(vec2(18,11)) as unknown as V2,soft=fwidth(p).mul(.6).toVar()
  const bar=(d:F,aa:F)=>smoothstep(float(1.5).sub(aa),float(1.5).add(aa),d).oneMinus()
  return max(bar(abs(p.x.sub(6.5)),soft.x),bar(abs(p.y.sub(5.5)),soft.y)) as F
}

function clothOf(u:SkyUniforms){
  const place=flown(u),at=positionGeometry.x,down=positionGeometry.y,e=.02
  const bent=varying(Fn(()=>{
    const here=place(at,down)
    return normalize(cross(place(at.add(e),down).sub(here),place(at,down.add(e)).sub(here)))
  })() as unknown as V3)
  // The sun shines through thin cloth: the side that it does not reach takes half of what the other one gets.
  const own=normalize(bent),eyed=own.mul(select(dot(own,cameraPosition.sub(positionWorld)).lessThan(0),-1,1)).toVar()
  const behind=dot(eyed,u.sunDir).lessThan(0),n=eyed.mul(select(behind,-1,1)) as V3
  const material=new SheenMaterial(light=>{
    masonryLight(light,u,n)
    light.directDiffuse.mulAssign(select(behind,.5,1))
    addLamplight(light,positionWorld,n)
  })
  material.side=DoubleSide
  material.roughness=.86
  material.positionNode=place(at,down)
  material.normalNode=normalize(cameraViewMatrix.mul(vec4(n,0)).xyz)
  material.colorNode=mix(vec3(WHITE.r,WHITE.g,WHITE.b),vec3(BLUE.r,BLUE.g,BLUE.b),cross11by18()).mul(u.rain.mul(u.snow.oneMinus()).mul(-.28).add(1))
  return material
}
/** A white pole with a knob, in an iron socket. Along y, a metre is a metre. */
function poleShape(sides:number){
  const knob=Array.from({length:6},(_,i)=>[.036*Math.sin(.45+i*.538),POLE+.02-.036*Math.cos(.45+i*.538)])
  return new LatheGeometry([[0,-.02],[.034,-.02],[.034,.22],[.021,.226],[.016,POLE-.02],...knob].map(([x,y])=>new Vector2(Math.max(0,x),y)),sides)
}
function poleOf(u:SkyUniforms){
  const material=new SheenMaterial(light=>{addLamplight(light,positionWorld,along)}),side=vec3(wall.y.negate(),0,wall.x),rise=cross(side,along)
  const turned=(p:V3)=>side.mul(p.x).add(along.mul(p.y)).add(rise.mul(p.z)) as unknown as V3
  material.roughness=.5
  material.positionNode=mast.xyz.add(turned(positionGeometry as unknown as V3).mul(mast.w))
  material.normalNode=normalize(cameraViewMatrix.mul(vec4(normalize(varying(turned(attribute<'vec3'>('normal','vec3') as unknown as V3))),0)).xyz)
  material.colorNode=mix(vec3(.05,.055,.06),vec3(.8,.8,.78),smoothstep(.225,.23,positionGeometry.y)).mul(u.rain.mul(-.1).add(1))
  return material
}

export interface FlagRow {props?:{visible:boolean;userData:{masts?:readonly Mast[]}}|null}
export interface Now extends When {hour:number}
/** Whether the flag of a house is out at an hour of its day. */
export const isOut=({roll}:Pick<Mast,'roll'>,day:FlagDay|undefined,hour:number)=>{
  if(!day||roll>=(day.official?KEEP.official:KEEP.customary))return false
  const late=roll*997%1*SPREAD
  // Through the night of Midsummer they stay where they are.
  return hour>=(day.from?day.from+late:0)&&hour<(day.to===24?24:day.to-late)
}

/** The flags on the houses around the eye. Without a flag day nothing of it exists. */
export function createFlags(u:SkyUniforms,fine:boolean){
  const group=new Group(),lots=new FlagLots(),known=new WeakMap<readonly Mast[],Uint8Array>()
  group.name='Flags'
  /** Those that fly within reach of the ears. */
  const close:Mast[]=[]
  let day:FlagDay|undefined,last=NaN,made:{masts:InstancedBufferAttribute;walls:InstancedBufferAttribute;shapes:InstancedBufferGeometry[]}|undefined,tick=0,shown=0
  function make(){
    const masts=new InstancedBufferAttribute(new Float32Array(4*ROOM),4).setUsage(DynamicDrawUsage),walls=new InstancedBufferAttribute(new Float32Array(3*ROOM),3).setUsage(DynamicDrawUsage)
    const [across,down]=fine?[22,9]:[9,3],sheet=new PlaneGeometry(1,1,across,down).translate(.5,.5,0)
    const shapes=([[sheet,clothOf(u)],[poleShape(fine?10:5),poleOf(u)]] as const).map(([from,material])=>{
      const shape=new InstancedBufferGeometry().copy(from as BufferGeometry as InstancedBufferGeometry),mesh=new Mesh<BufferGeometry>(shape,material)
      shape.setAttribute('mast',masts).setAttribute('wall',walls)
      shape.instanceCount=0
      // They follow the eye through the city.
      mesh.frustumCulled=false
      mesh.castShadow=mesh.receiveShadow=true
      group.add(mesh)
      return shape
    })
    return {masts,walls,shapes}
  }
  return {group,
    lots,close:close as readonly Mast[],
    /** A new ride begins: its day is another one, and every house is seen anew. */
    reset(){lots.reset();last=NaN},
    get count(){return shown},
    /** Once a picture. `ahead` is where the eye looks. */
    update(now:Now,eye:{x:number;z:number},ahead:{x:number;z:number},tiles:Iterable<FlagRow>){
      // Another hour, as in the settings, changes every house at once.
      const jumped=!(Math.abs(now.hour-last)<=.2)
      last=now.hour
      if(tick++%12&&!jumped)return
      day=lots.on(now)
      if(!day&&!shown){
        group.visible=false
        close.length=0
        return
      }
      made??=make()
      const {masts,walls,shapes}=made
      let n=0
      close.length=0
      for(const {props} of tiles){
        const own=props?.visible?props.userData.masts:undefined
        if(!own?.length)continue
        let out=known.get(own)
        const fresh=!out||jumped
        if(!out)known.set(own,out=new Uint8Array(own.length))
        for(let i=0;i<own.length;i++){
          const one=own[i],x=one.x-eye.x,z=one.z-eye.z,wanted=isOut(one,day,now.hour)?1:0
          // Nobody sees who puts it out: it comes and goes behind the back of the player.
          if(out[i]!==wanted&&(fresh||x*ahead.x+z*ahead.z<-3||Math.hypot(x,z)>UNSEEN))out[i]=wanted
          if(!out[i]||n===ROOM||Math.abs(x)>NEAR||Math.abs(z)>NEAR)continue
          if(Math.hypot(x,z)<HEARD)close.push(one)
          masts.setXYZW(n,one.x,one.y,one.z,one.size)
          walls.setXYZ(n++,one.east,one.south,one.roll)
        }
      }
      shown=n
      group.visible=n>0
      for(const shape of shapes)shape.instanceCount=n
      masts.needsUpdate=walls.needsUpdate=n>0
    },
    dispose(){
      for(const mesh of group.children)if(mesh instanceof Mesh){
        const {geometry,material}=mesh as Mesh<BufferGeometry,SheenMaterial>
        geometry.dispose()
        material.dispose()
      }
    }}
}
