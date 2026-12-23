import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,Discard,abs,attribute,cameraProjectionMatrix,cameraViewMatrix,diffuseColor,dot,float,length,max,mix,normalWorldGeometry,positionGeometry,positionWorld,
  select,smoothstep,varying,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from './gpu/display.js'
import {LitMaterial,type Light} from './gpu/lit.js'
import {DEEP,FarLamps} from './gpu/far-lamps.js'
import {four,pair} from './gpu/nodes.js'
import {look,pictureNode} from './gpu/passes.js'
import {createDistantLamps} from './optics/distant-lamps.js'
import {eachLamp,pooled,type LightCity,type LightTime} from './optics/lamps.js'

type F=Node<'float'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
// Lamplight for phones, which have no room for the light pass. Every pool is
// drawn from above into one small map around the eye, and the ground and the
// walls look their own light up in it. Alpha holds the height of the highest lamp.
const SIDE=160,TEXELS=256,LAMPS=256
/** The middle of the map lies this far ahead of the eye, as nobody sees what is behind it. */
const AHEAD=44
const map=new T.RenderTarget(TEXELS,TEXELS,{type:T.HalfFloatType,depthBuffer:false})
const pools=pictureNode(map.texture)
/** Centre, height of the eye, and one while lamps are lit. */
const area=four()
/** Where the eye is on the ground. */
const seat=pair()
let phone=false
/** The street lamps beyond the map. They light the ground there exactly as they do inside it. */
let far:FarLamps|undefined
/** Have the materials built from now on look for lamplight. */
export const usePhoneLamps=(on=true)=>{
  phone=on
  if(on)far??=lampsFar()
}
const lampsFar=()=>new FarLamps((_high,d,reach)=>.42*Math.max(0,1-d*d/(reach*reach))**2/(28.5+d*d),2.5)

/** Add the lamplight that reaches a place in the world, on a surface that faces `n`. An upright one takes a `share` of what falls on the ground.
 * `soft` holds the brightest light back, for pale concrete that would burn out. */
export function addLamplight(light:Light,at:V3,n:V3,share=(_pool:V3):F=>float(.62),soft=0){
  const beyond=far
  if(!phone||!beyond)return
  If(area.w.greaterThan(.5),()=>{
    // A wall is lit by the pool in front of it.
    const uv=at.xz.add(n.xz.mul(1.1)).sub(area.xy).div(SIDE).toVar()
    const edge=smoothstep(.4,.49,max(abs(uv.x),abs(uv.y))).oneMinus().toVar(),all=vec3(0).toVar()
    If(edge.greaterThan(0),()=>{
      const pool=look(pools,uv.add(.5)).toVar(),below=pool.a.add(area.z).sub(at.y)
      all.assign(pool.rgb.mul(edge).mul(smoothstep(-.3,1.8,below)).mul(smoothstep(...DEEP,below).oneMinus()).mul(mix(share(pool.rgb),1,smoothstep(.3,.7,abs(n.y)))).mul(smoothstep(-.7,0,n.y)))
    })
    beyond.shine(at,n,length(at.xz.sub(seat)),edge.oneMinus(),more=>{all.addAssign(more)})
    if(soft)all.divAssign(max(all.r,all.g).mul(soft).add(1))
    light.indirectDiffuse.addAssign(diffuseColor.rgb.mul(all))
  })
}
/** For fittings of the street. */
export const fitting=(light:Light)=>addLamplight(light,positionWorld,normalWorldGeometry,undefined,.3)
/** Where a pool is bright, its lamp is right overhead. It then lights heads and shoulders, and only grazes the rest of a body. */
const body=(light:Light)=>addLamplight(light,positionWorld,normalWorldGeometry,pool=>float(.4).div(max(pool.r,pool.g).mul(.25).add(1)))
/** The last word on light for whatever stands or moves on the street, on phones. */
export const streetLight=()=>phone?body:undefined

/** A plain material of the street that takes the light too, where there is any. */
export function lampLit(props:T.MeshLambertMaterialParameters={}){
  const mat=new LitMaterial(fitting)
  mat.setValues({vertexColors:true,side:T.DoubleSide,...props})
  return mat
}

const corners=new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3)
function quads(...names:string[]){
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',corners)
  g.setIndex([0,1,2,2,1,3])
  return {g,data:names.map(name=>{
    const data=new T.InstancedBufferAttribute(new Float32Array(LAMPS*4),4).setUsage(T.DynamicDrawUsage)
    g.setAttribute(name,data)
    return data
  })}
}

export function createLamplight(display:Display,city:LightCity,haze:Node<'float'>){
  const distant=createDistantLamps(display,city,far??=lampsFar(),haze,1500)
  const {g,data:[place,light]}=quads('place','light')
  const poolMaterial=new NodeMaterial()
  {
    const own=attribute<'vec4'>('place','vec4'),at=varying(positionGeometry.xy.mul(own.z)),lamp=varying(attribute<'vec4'>('light','vec4')) as unknown as V4
    const size=varying(own.zw)
    Object.assign(poolMaterial,{lights:false,fog:false,depthTest:false,depthWrite:false,transparent:true,
      // Pools add up. The highest lamp wins the height.
      blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquationAlpha:T.MaxEquation,
      vertexNode:vec4(own.xy.add(positionGeometry.xy.mul(own.z)).mul(2/SIDE),.5,1),
      fragmentNode:Fn(()=>{
        const across=dot(at,at).toVar(),reach=size.x.mul(size.x).toVar()
        Discard(across.greaterThan(reach))
        const rise=select(lamp.w.greaterThan(40),25,2.5),fade=across.div(reach).oneMinus()
        return vec4(lamp.rgb.mul(lamp.w).mul(fade).mul(fade).mul(rise.add(3.5).add(across).reciprocal().mul(.42)),size.y)
      })()})
  }
  const mesh=new T.Mesh(g,poolMaterial),screen=new T.OrthographicCamera()
  mesh.frustumCulled=false
  // A soft round glow on every lamp head. WebGPU draws points one pixel wide, so these are squares.
  const {g:glow,data:[haloAt,haloTint]}=quads('halo','tint')
  const haloMaterial=new NodeMaterial()
  {
    const at=varying(positionGeometry.xy),tint=varying(attribute<'vec4'>('tint','vec4').rgb) as unknown as V3
    Object.assign(haloMaterial,{lights:false,fog:false,transparent:true,depthWrite:false,
      // Adds light, and leaves the mark of leaves in alpha alone.
      blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
      vertexNode:cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(attribute<'vec4'>('halo','vec4').xyz,1)).add(vec4(positionGeometry.xy.mul(.9),0,0))),
      fragmentNode:vec4(tint.mul(max(0,length(at).oneMinus()).pow(2.6)),0)})
  }
  const halos=new T.Mesh(glow,haloMaterial)
  halos.name='Lamp glow'
  halos.frustumCulled=halos.visible=false
  const old=new T.Color(),towards=new T.Vector3(),ahead=new T.Vector3(),middle=new T.Vector3()
  let ready=false
  function off(){
    halos.visible=false
    distant.off()
    area.value.w=0
  }
  /** Draw the pools around the eye. Call it outside other passes. */
  function update(camera:T.Camera,ctx:LightTime,on:boolean){
    const eye=camera.position
    // The first frame draws nothing in the dark, so that dusk brings no new shaders.
    const first=!ready
    ready=true
    if(!first&&(!on||ctx.night<=.02))return off()
    let count=0,glows=0
    const dark=on&&ctx.night>.02&&(ctx.below??0)<=.99
    distant.update(eye,dark?ctx.night:0)
    if(first)distant.dots.visible=true
    seat.value.set(eye.x,eye.z)
    camera.getWorldDirection(ahead)
    // Whole texels, so that a pool does not shimmer as the eye moves.
    const texel=SIDE/TEXELS,cx=Math.round((eye.x+ahead.x*AHEAD)/texel)*texel,cz=Math.round((eye.z+ahead.z*AHEAD)/texel)*texel
    eachLamp(city,ctx,middle.set(cx,eye.y,cz),true,pooled((x,y,z,reach,watt,r,g,b)=>{
      const far=Math.max(Math.abs(x-cx),Math.abs(z-cz))
      if(count===LAMPS||watt<=.004||far>SIDE/2+reach)return
      place.setXYZW(count,x-cx,z-cz,reach,y-eye.y)
      light.setXYZW(count++,r,g,b,watt)
      if(watt<=ctx.night*20)return
      towards.set(eye.x-x,eye.y-y,eye.z-z)
      const distance=towards.length(),share=.34*ctx.night*Math.max(0,1-distance/110)
      if(share<=0)return
      towards.multiplyScalar(Math.min(.4,distance*.4)/Math.max(distance,.01))
      haloAt.setXYZ(glows,x+towards.x,y+towards.y,z+towards.z)
      haloTint.setXYZ(glows++,r*share,g*share,b*share)
    }))
    if(!count&&!dark&&!first)return off()
    place.needsUpdate=light.needsUpdate=haloAt.needsUpdate=haloTint.needsUpdate=true
    g.instanceCount=count
    glow.instanceCount=glows
    halos.visible=glows>0||first
    area.value.set(cx,cz,eye.y,1)
    const target=display.getRenderTarget(),alpha=display.getClearAlpha(),{autoUpdate,needsUpdate}=display.shadowMap
    display.getClearColor(old)
    display.shadowMap.autoUpdate=display.shadowMap.needsUpdate=false
    display.setClearColor(0,0)
    try{
      display.setRenderTarget(map)
      display.render(mesh as unknown as T.Scene,screen)
    }finally{
      display.setRenderTarget(target)
      display.setClearColor(old,alpha)
      Object.assign(display.shadowMap,{autoUpdate,needsUpdate})
    }
  }
  return {halos,dots:distant.dots,update}
}
