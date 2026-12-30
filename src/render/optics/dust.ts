import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Break,Fn,If,Loop,acos,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,dot,exp,float,length,max,min,mod,normalize,positionGeometry,renderGroup,screenSize,sin,smoothstep,uniformArray,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {frost} from '../frost.js'
import {colour as colour3,number,triple} from '../gpu/nodes.js'
import {ROCK} from './pillars.js'

type F=Node<'float'>
/** Crystals in the cube around the eye, and its side in metres. */
const MANY=60000,CUBE=44
/** Lamps that they mirror. */
const LAMPS=20
/** Metres that a plate sinks in a second. */
const SINK=.28

/** Diamond dust: single plates of ice around the eye, each a mirror that rocks as it sinks. One flashes when its face lies halfway between a lamp
 * and the eye. Close to a lamp the pillar is made of these flashes alone. */
export function createDust(clear?:(ahead:F)=>F){
  let state=9157
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296),seeds=new Float32Array(MANY*4)
  for(let i=0;i<MANY;i++)seeds.set([rand()*CUBE,rand()*CUBE,rand()*CUBE,rand()],i*4)
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  g.setIndex([0,1,2,2,1,3])
  g.setAttribute('seed',new T.InstancedBufferAttribute(seeds,4))
  g.instanceCount=MANY
  const places=Array.from({length:LAMPS},()=>new T.Vector4()),lights=Array.from({length:LAMPS},()=>new T.Vector4()),count=number(),time=number(),night=number(),share=number(1),sun=triple(),shine=colour3(),room=number(.7)
  const list=(values:T.Vector4[])=>uniformArray(values,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):Node<'vec4'>}
  const at=list(places),colour=list(lights),seed=attribute<'vec4'>('seed','vec4'),half=CUBE/2
  const lit=varyingProperty('vec3','dustLit'),deep=varyingProperty('float','dustAhead')
  const material=new NodeMaterial()
  material.vertexNode=Fn(()=>{
    const place=vec4(2,2,2,1).toVar(),phase=seed.w.mul(6.2832).toVar()
    const p=seed.xyz.add(vec3(time.mul(.11).add(sin(time.mul(.7).add(phase)).mul(.12)),time.mul(-SINK).mul(seed.w.mul(.7).add(.65)),time.mul(-.07).add(sin(time.mul(.6).add(phase.mul(3))).mul(.12))))
    const off=mod(p.sub(cameraPosition).add(half),CUBE).sub(half).toVar(),range=length(off).toVar(),mv=cameraViewMatrix.mul(vec4(off.add(cameraPosition),1)).toVar(),ahead=mv.z.negate()
    const clip=cameraProjectionMatrix.mul(mv).toVar()
    lit.assign(vec3(0))
    If(ahead.greaterThan(.6).and(clip.x.abs().lessThan(clip.w)).and(clip.y.abs().lessThan(clip.w)).and(range.lessThan(half)),()=>{
      const eye=off.div(range).negate().toVar(),pace=seed.w.mul(23).fract().mul(5).add(2.5)
      // Which way the plate leans now, as the slope of its face.
      const lean=vec2(sin(time.mul(pace).add(phase.mul(7))),sin(time.mul(pace.mul(1.13)).add(phase.mul(13)))).mul(seed.w.mul(97).fract().sqrt()).mul(ROCK*1.9).toVar()
      Loop(LAMPS,({i})=>{
        If(float(i).greaterThanEqual(count),()=>{Break()})
        const lamp=at.element(i).toVar(),way=lamp.xyz.sub(off).toVar(),far=length(way).toVar(),middle=way.div(far).add(eye).toVar()
        const steep=max(middle.y.abs(),.02).toVar(),miss=middle.xz.div(steep).sub(lean).toVar()
        // A lamp is not a point, so a flash lasts a little while.
        const size=lamp.w.div(far.add(range)).add(.0035).toVar(),hit=exp(dot(miss,miss).div(size.mul(size)).mul(-.5)).toVar()
        // At a flat angle ice mirrors nearly all of the light.
        const sine=min(dot(normalize(middle),eye).abs(),1),mirrored=float(1).sub(sine).pow(5).mul(.96).add(.036)
        lit.addAssign(colour.element(i).rgb.mul(hit).mul(mirrored).div(far.mul(far).add(4)))
      })
      lit.mulAssign(night)
      If(shine.r.greaterThan(0),()=>{
        // The sun goes through them too. Most is hardly bent, much of it by the angle of the halo, and one gleams for a blink as it turns.
        const away=acos(dot(eye,sun).negate().clamp(-1,1)).toVar(),round=away.sub(.385).div(.05)
        lit.addAssign(shine.mul(sin(time.mul(pace.mul(.8)).add(phase.mul(29))).max(0).pow(140)).mul(exp(away.mul(-4.2)).add(exp(round.mul(round).negate()).mul(.3)).add(.012)))
      })
      const strength=max(lit.r,max(lit.g,lit.b))
      If(strength.greaterThan(.00002),()=>{
        deep.assign(ahead)
        const pixel=clip.w.div(screenSize.y).mul(2)
        lit.mulAssign(smoothstep(room,room.add(1.1),range).mul(smoothstep(half*.7,half,range).oneMinus()).div(range.add(1.5)))
        clip.xy.addAssign(positionGeometry.xy.mul(pixel).mul(vec2(screenSize.y.div(screenSize.x),1)).mul(2.6))
        place.assign(clip)
      })
    })
    return place
  })()
  const spot=Fn(()=>{
    const d=positionGeometry.xy.toVarying()
    return vec4(lit.mul(exp(dot(d,d).mul(-4.5))).mul(frost).mul(share).mul(clear?clear(deep):1),0)
  })()
  Object.assign(material,{name:'Diamond dust',fragmentNode:spot,lights:false,fog:false,transparent:true,depthWrite:false,depthTest:!clear,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
  const mesh=new T.Mesh(g,material)
  mesh.name='Diamond dust'
  mesh.frustumCulled=false
  mesh.renderOrder=9001
  mesh.visible=false
  const found:{score:number;x:number;y:number;z:number;r:number;g:number;b:number}[]=[]
  return {mesh,time,night,share,sun,shine,/** Metres around the eye without ice, inside a vehicle. */room,
    begin(){found.length=0},
    /** `x`, `y`, `z` is from the eye. */
    add(x:number,y:number,z:number,watt:number,r:number,g:number,b:number){
      const far=Math.hypot(x,z)
      if(far<110&&watt>0)found.push({score:watt/(far+12),x,y,z,r:r*watt,g:g*watt,b:b*watt})
    },
    end(){
      found.sort((a,b)=>b.score-a.score)
      count.value=Math.min(LAMPS,found.length)
      for(let i=0;i<count.value;i++){const {x,y,z,r,g,b}=found[i];places[i].set(x,y,z,.16);lights[i].set(r,g,b,0)}
    },
    dispose(){g.dispose();material.dispose()}}
}
