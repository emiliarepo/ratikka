import * as T from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,Loop,Discard,abs,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,diffuseColor,distance,dot,float,fwidth,int,length,max,mix,normalWorldGeometry,positionGeometry,positionWorld,
  renderGroup,select,smoothstep,uniformArray,varying,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from './gpu/display.js'
import {SheenMaterial,type Light} from './gpu/lit.js'
import {DEEP,FarLamps} from './gpu/far-lamps.js'
import {darkCar,lampPool,overhead,passBy,mirrors,streaksOn,WARM,WINDOW} from './gpu/lamplight.js'
import {four,number,pair} from './gpu/nodes.js'
import {look,pictureNode} from './gpu/passes.js'
import {createDistantLamps} from './optics/distant-lamps.js'
import {beamCentre,eachLamp,eachShop,nearServiceLights,sightline,type Lamp,type LightCity,type LightTime} from './optics/lamps.js'
import {street} from './rainlight/shaders.js'
import {streetFill} from './street-sky.js'
import type {SkyUniforms} from './weather.js'
import {rainfall,wetness} from './wetness.js'

type F=Node<'float'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
type List={element(i:Node<'int'>):V4}
// Lamplight for phones, which have no room for the light pass. Every pool is
// drawn from above into one small map around the eye, and the ground and the
// walls look their own light up in it. Alpha holds the height of the highest lamp over `LOWEST`.
const SIDE=160,TEXELS=256,LAMPS=256
/** Below every lamp. The map starts at zero and keeps the highest value, so a height under zero would be lost. */
const LOWEST=-128
/** The middle of the map lies this far ahead of the eye, as nobody sees what is behind it. */
const AHEAD=44
const map=new T.RenderTarget(TEXELS,TEXELS,{type:T.HalfFloatType,depthBuffer:false})
const pools=pictureNode(map.texture)
/** Centre, nothing, and one while lamps are lit. */
const area=four()
/** The lamps that wet ground mirrors, strongest first, as numbers of `Lamplight.picture`. No texture holds them. */
const MIRRORED=6,SLOTS=9
const blank=()=>Array.from({length:SLOTS},()=>new T.Vector4())
const mirrorPlaces=blank(),mirrorLights=blank()
// In the group of the whole picture. As values of one object they would never reach ground that stands still.
const shared=(values:T.Vector4[])=>uniformArray(values,'vec4').setGroup(renderGroup) as unknown as List
const mirrorPlace=shared(mirrorPlaces),mirrorLight=shared(mirrorLights)
const wet=number(),mirrorCount=number()
/** How strongly lamps glow in the wet air, which ends with the rain. */
const shower=number()
/** Where the eye is on the ground. */
const seat=pair()
let phone=false,daylight:SkyUniforms|undefined
/** The street lamps beyond the map. They light the ground there exactly as they do inside it. */
let far:FarLamps|undefined
/** Have the materials built from now on look for lamplight. */
export const usePhoneLamps=(on=true,sky?:SkyUniforms)=>{
  daylight=sky
  phone=on
  if(on)far??=lampsFar()
}
const lampsFar=()=>new FarLamps((_high,d,reach)=>.42*Math.max(0,1-d*d/(reach*reach))**2/(28.5+d*d),2.5)

/** Add the lamplight that reaches a place in the world, on a surface that faces `n`. An upright one takes a `share` of what falls on the ground.
 * `soft` holds the brightest light back, for pale concrete that would burn out. */
export function addLamplight(light:Pick<Light,'indirectDiffuse'>,at:V3,n:V3,share=(_pool:V3):F=>float(.62),soft=0){
  const beyond=far
  if(!phone||!beyond)return
  If(area.w.greaterThan(.5),()=>{
    // A wall is lit by the pool in front of it.
    const uv=at.xz.add(n.xz.mul(1.1)).sub(area.xy).div(SIDE).toVar()
    const edge=smoothstep(.4,.49,max(abs(uv.x),abs(uv.y))).oneMinus().toVar(),all=vec3(0).toVar()
    If(edge.greaterThan(0),()=>{
      const pool=look(pools,uv.add(.5)).toVar(),below=pool.a.add(LOWEST).sub(at.y)
      all.assign(pool.rgb.mul(edge).mul(smoothstep(-.3,1.8,below)).mul(smoothstep(...DEEP,below).oneMinus()).mul(mix(share(pool.rgb),1,smoothstep(.3,.7,abs(n.y)))).mul(smoothstep(-.7,0,n.y)))
    })
    beyond.shine(at,n,length(at.xz.sub(seat)),edge.oneMinus(),more=>{all.addAssign(more)})
    if(soft)all.divAssign(max(all.r,all.g).mul(soft).add(1))
    light.indirectDiffuse.addAssign(lampPool(diffuseColor.rgb.mul(all).toVar(),false))
  })
}
/** The lamplight in the air at a place, for the drops of rain. */
export const lampAir=(at:V3)=>{
  const uv=at.xz.sub(area.xy).div(SIDE).toVar(),edge=smoothstep(.4,.49,max(abs(uv.x),abs(uv.y))).oneMinus()
  const pool=look(pools,uv.clamp(-.5,.5).add(.5)).toVar(),below=pool.a.add(LOWEST).sub(at.y)
  return pool.rgb.mul(edge).mul(smoothstep(-.3,1.8,below)).mul(area.w)
}
/** Add the long streaks of the lamps ahead to a wet surface. `level` is 1 where it lies flat. */
export function addStreaks(light:Pick<Light,'directSpecular'>,at:V3,level:F){
  if(!phone)return
  const flat=smoothstep(.9,.985,level).mul(wet).toVar(),metre=fwidth(at.xz).toVar()
  If(flat.greaterThan(.01),()=>{
    light.directSpecular.addAssign(streaksOn(at,flat,metre,(_ahead,use)=>{
      Loop({start:int(0),end:int(mirrorCount),type:'int'},({i}:{i:Node<'int'>})=>{use(mirrorPlace.element(i).toVar(),mirrorLight.element(i).toVar())})
    }).mul(mix(1.7,1.1,street.live)))
  })
}
/** How far night has come, for what is painted by the light of the street. Ask while a shader is built. */
export const nightLight=()=>daylight?.night
/** The light of the sky at eye height as a share of what a clear noon has there, for glass that is painted and mirrors nothing. It stays 1 until the sun is low.
 * Ask while a shader is built. */
export const skyLeft=()=>daylight&&mix(daylight.horizon.div(vec3(.909,.995,.952)).min(1),vec3(1),smoothstep(.1,.35,daylight.sunDir.y))
/** The way to the sun. */
export const sunWay=()=>daylight?.sunDir
/** What the sun gives to level ground in the open. */
export const sunOnGround=()=>daylight?.open.sub(daylight.shaded)
/** For fittings of the street. */
export const fitting=(light:Light)=>{
  addLamplight(light,positionWorld,normalWorldGeometry,undefined,.3)
  addStreaks(light,positionWorld,normalWorldGeometry.y)
}
/** Where a pool is bright, its lamp is right overhead. It then lights heads and shoulders, and only grazes the rest of a body. */
const body=(light:Light)=>addLamplight(light,positionWorld,normalWorldGeometry,pool=>float(.4).div(max(pool.r,pool.g).mul(.25).add(1)))
/** Street actors see the same sky as the ground under them. The wall
 * opposite the sun and the pavement light the shaded side of a body. */
export function streetLight(){
  const sky=daylight,lamps=phone
  if(!sky?.streetSky.value)return lamps?body:undefined
  return (light:Light)=>{
    const fill=streetFill(sky,positionWorld).toVar()
    const away=dot(normalWorldGeometry,sky.sunDir).negate().clamp(0,1)
    const below=normalWorldGeometry.y.negate().clamp(0,1)
    const bounce=away.mul(fill.r.oneMinus().max(0)).add(below.mul(.32)).mul(sky.sunBright).mul(sky.bounced.oneMinus())
    light.indirectDiffuse.mulAssign(fill.add(vec3(1.37,.78,.39).mul(bounce)))
    light.indirectSpecular.mulAssign(fill.min(1))
    const blocked=fill.b.oneMinus().max(0)
    light.directDiffuse.mulAssign(blocked.mul(.69).oneMinus())
    if(lamps)body(light)
  }
}

/** A plain material of the street that takes the light too, where there is any. `then` has the last word on it. */
export function lampLit(props:T.MeshStandardMaterialParameters={},then?:(light:Light)=>void){
  const mat=new SheenMaterial(then?light=>{fitting(light);then(light)}:fitting)
  mat.roughness=.72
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

const shopPane=(ahead:number)=>ahead>4&&ahead<=WINDOW+Math.PI

/** The lamps in front of the eye that shine most in wet ground, with the share of each. The weakest fades in, so that none jumps. */
export function mirroredLamps(eye:T.Vector3,way:T.Vector3,each:(visit:(...lamp:Lamp)=>void)=>void,open:(x:number,y:number,z:number)=>number){
  let rows:{score:number;lamp:Lamp;seen:number}[]=[]
  each((x,y,z,reach,watt,r,g,b,ahead,pane)=>{
    const dx=x-eye.x,dz=z-eye.z,gap=Math.hypot(dx,dz)
    // Beside the view a lamp fades, and does not go out.
    const side=T.MathUtils.smoothstep((dx*way.x+dz*way.z)/Math.max(gap,.01),.64,.95)*T.MathUtils.smoothstep(gap,2,5)
    if(!side||!mirrors(dx,dz,ahead))return
    // Headlights are dipped. Tail lights are faint, but red, low over the road and right ahead. The windows of a tram are as low and get no such help.
    // A wide, low shopfront fills the foreground. Give it the same
    // area as in the light buffer and let its importance fall with range.
    const weight=ahead===undefined?(y<eye.y+1&&g<r*.5?60:1):shopPane(ahead)?195/(gap+6):.07
    rows.push({score:watt*Math.max(r,g,b)*weight/(gap+12),lamp:[x,y,z,reach,watt,r,g,b,ahead,pane],seen:side})
  })
  const sort=()=>rows.sort((a,b)=>b.score-a.score)
  // Looking past the houses takes time, so only the best are tried.
  rows=sort().slice(0,MIRRORED*2)
  for(const row of rows)row.score*=row.seen*=open(row.lamp[0],row.lamp[1],row.lamp[2])
  const rest=sort()[MIRRORED]?.score??0
  return rows.slice(0,MIRRORED).filter(r=>r.score>rest).map(({score,lamp,seen}):readonly [Lamp,number]=>[lamp,Math.min(1,(score-rest)/score*4)*seen])
}
/** Streaks come and go over a third of a second, whether a house, the edge of the view or a stronger lamp takes them away.
 * `most` is how far a share may change now. Headlights and the faint tail lights move, are new in every frame and take their share at once. */
export function easedLamps(){
  let shown=new Map<string,readonly [Lamp,number]>()
  return (chosen:readonly (readonly [Lamp,number])[],most:number)=>{
    const next=new Map<string,readonly [Lamp,number]>(),moving:(readonly [Lamp,number])[]=[]
    const key=([x,,z]:Lamp)=>x+','+z
    for(const row of chosen){
      const [,,,,watt,,,,ahead]=row[0]
      if(ahead===undefined?watt<20:!shopPane(ahead))moving.push(row)
      else next.set(key(row[0]),row)
    }
    for(const [name,[lamp]] of shown)if(!next.has(name))next.set(name,[lamp,0])
    for(const [name,[lamp,share]] of next){
      const was=shown.get(name)?.[1]??0,now=was+T.MathUtils.clamp(share-was,-most,most)
      if(now>0)next.set(name,[lamp,now])
      else next.delete(name)
    }
    shown=next
    return [...moving,...[...next.values()].sort((a,b)=>b[1]-a[1])].slice(0,SLOTS)
  }
}
export function createLamplight(display:Display,city:LightCity,haze:Node<'float'>){
  const distant=createDistantLamps(display,city,far??=lampsFar(),haze,1500,WARM)
  const {g,data:[place,light,axes]}=quads('place','light','axes')
  const poolMaterial=new NodeMaterial()
  {
    const own=attribute<'vec4'>('place','vec4'),at=varying(positionGeometry.xy.mul(own.z)),lamp=varying(attribute<'vec4'>('light','vec4')) as unknown as V4
    const size=varying(own.zw),axis=attribute<'vec4'>('axes','vec4')
    const offset=axis.xy.mul(positionGeometry.x).add(axis.zw.mul(positionGeometry.y))
    Object.assign(poolMaterial,{lights:false,fog:false,depthTest:false,depthWrite:false,transparent:true,
      // Pools add up. The highest lamp wins the height.
      blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquationAlpha:T.MaxEquation,
      vertexNode:vec4(own.xy.add(offset).mul(2/SIDE),.5,1),
      fragmentNode:Fn(()=>{
        const across=dot(at,at).toVar(),reach=size.x.mul(size.x).toVar()
        Discard(across.greaterThan(reach))
        const rise=select(lamp.w.greaterThan(40),25,2.5),fade=across.div(reach).oneMinus()
        const falloff=fade.mul(fade).mul(fade).mul(1.32)
        return vec4(lamp.rgb.mul(lamp.w).mul(falloff).mul(rise.add(3.5).add(across).reciprocal().mul(.42)),size.y)
      })()})
  }
  const mesh=new T.Mesh(g,poolMaterial),screen=new T.OrthographicCamera()
  mesh.frustumCulled=false
  // A soft round glow on every lamp head, and in rain a wide one in the wet air around it. WebGPU draws points one pixel wide, so these are squares.
  const {g:glow,data:[haloAt,haloTint]}=quads('halo','tint')
  const haloMaterial=new NodeMaterial()
  {
    // Close by, the wide glow would lie over the whole picture like a veil.
    const lampAt=attribute<'vec4'>('halo','vec4').xyz,air=varying(shower.mul(smoothstep(6,20,distance(lampAt,cameraPosition))))
    const size=mix(.9,6.5,shower),at=varying(positionGeometry.xy.mul(size)),tint=varying(attribute<'vec4'>('tint','vec4').rgb) as unknown as V3
    Object.assign(haloMaterial,{lights:false,fog:false,transparent:true,depthWrite:false,
      // Adds light, and leaves the mark of leaves in alpha alone.
      blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
      vertexNode:cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(lampAt,1)).add(vec4(positionGeometry.xy.mul(size),0,0))),
      fragmentNode:vec4(tint.mul(max(0,length(at).div(.9).oneMinus()).pow(2.6).add(max(0,length(at).div(size).oneMinus()).pow(2.4).mul(air).mul(1.1))),0)})
  }
  const halos=new T.Mesh(glow,haloMaterial)
  halos.name='Lamp glow'
  halos.frustumCulled=halos.visible=false
  const old=new T.Color(),towards=new T.Vector3(),ahead=new T.Vector3(),middle=new T.Vector3()
  const ease=easedLamps()
  let clock=0
  function mirror(camera:T.PerspectiveCamera,ctx:LightTime&{season?:string;time?:number},give:(...lamp:Lamp)=>void){
    wet.value=ctx.season!=='winter'?wetness(ctx)*ctx.night:0
    shower.value=ctx.season!=='winter'?rainfall(ctx)*ctx.night:0
    mirrorCount.value=0
    if(!wet.value)return eachShop(city,ctx,camera.position,give)
    // A new one in every frame, for it holds on to a tile that may be let go.
    const eye=camera.position,open=sightline(city)
    camera.getWorldDirection(towards)
    const time=ctx.time??0,chosen=ease(mirroredLamps(eye,towards,visit=>{
      eachLamp(city,ctx,eye,true,visit)
      // Let the nearest open windows compete for the same six streaks.
      eachShop(city,ctx,eye,(x,y,z,reach,watt,r,g,b,ahead,pane)=>{
        give(x,y,z,reach,watt,r,g,b,ahead,pane)
        visit(x,y,z,reach,watt,r,g,b,ahead,pane)
      })
    },(x,y,z)=>open(eye,x,y,z)),Math.abs(time-clock)*3)
    clock=time
    chosen.forEach(([[x,y,z,,watt,r,g,b,ahead],share],i)=>{
      const [,green,blue]=ahead===undefined?WARM:[1,1,1]
      mirrorPlaces[i].set(x,y,z,share*.9)
      // Each window sample stands for about four metres of luminous glass.
      const power=ahead!==undefined&&shopPane(ahead)?watt*4:watt
      mirrorLights[i].set(r*power,g*power*green,b*power*blue,ahead===undefined?0:ahead+4)
    })
    mirrorCount.value=chosen.length
  }
  let ready=false
  function off(){
    halos.visible=false
    distant.off()
    area.value.w=wet.value=shower.value=0
  }
  /** Draw the pools around the eye. Call it outside other passes. */
  function update(camera:T.PerspectiveCamera,ctx:LightTime&{season?:string;time?:number},on:boolean){
    const eye=camera.position
    darkCar(ctx.below)
    // The first frame draws nothing in the dark, so that dusk brings no new shaders.
    const first=!ready
    ready=true
    if(!first&&(!on||ctx.night<=.02&&!nearServiceLights(city,eye)))return off()
    let count=0,glows=0
    const dark=on&&ctx.night>.02&&(ctx.below??0)<=.99
    distant.update(eye,dark?ctx.night:0,ctx)
    if(first)distant.dots.visible=true
    seat.value.set(eye.x,eye.z)
    camera.getWorldDirection(ahead)
    // Whole texels, so that a pool does not shimmer as the eye moves.
    const texel=SIDE/TEXELS,cx=Math.round((eye.x+ahead.x*AHEAD)/texel)*texel,cz=Math.round((eye.z+ahead.z*AHEAD)/texel)*texel
    const give=(x:number,y:number,z:number,reach:number,watt:number,r:number,g:number,b:number,angle?:number)=>{
      const far=Math.max(Math.abs(x-cx),Math.abs(z-cz))
      if(count===LAMPS||watt<=.004||far>SIDE/2+reach)return
      if(angle===undefined){
        if(ctx.cabin?.front)overhead(eye,x,y,z,reach,watt,g<r*.5)
        else if(ctx.cabin)passBy(eye,x,y,z,watt)
        axes.setXYZW(count,reach,0,0,reach)
        place.setXYZW(count,x-cx,z-cz,reach,y-LOWEST)
      }else{
        // Stretch the pool along the dipped beam and across the shop front.
        // Its back edge stops at the source, rather than lighting the room behind it.
        const pane=angle>4,turn=pane?angle-WINDOW:angle,dx=Math.sin(turn),dz=Math.cos(turn)
        const depth=reach*(pane?.39:beamCentre),halfWidth=reach*(pane?.62:.115)
        axes.setXYZW(count,dz*halfWidth,-dx*halfWidth,dx*depth,dz*depth)
        place.setXYZW(count,x-cx+dx*depth,z-cz+dz*depth,pane?3:4,y-LOWEST)
        watt*=pane?.79:.02
      }
      light.setXYZW(count++,r,g,b,watt)
      if(angle!==undefined||watt<=ctx.night*20)return
      towards.set(eye.x-x,eye.y-y,eye.z-z)
      const distance=towards.length(),share=.34*ctx.night*Math.max(0,1-distance/110)
      if(share<=0)return
      towards.multiplyScalar(Math.min(.4,distance*.4)/Math.max(distance,.01))
      haloAt.setXYZ(glows,x+towards.x,y+towards.y,z+towards.z)
      haloTint.setXYZ(glows++,r*share,g*share,b*share)
    }
    // Street lamps burn as warm as on a computer.
    eachLamp(city,ctx,middle.set(cx,eye.y,cz),true,(x,y,z,reach,watt,r,g,b,ahead)=>
      ahead===undefined?give(x,y,z,reach,watt,r,g*WARM[1],b*WARM[2]):give(x,y,z,reach,watt,r,g,b,ahead))
    mirror(camera,ctx,give)
    if(!count&&!dark&&!first)return off()
    place.needsUpdate=axes.needsUpdate=light.needsUpdate=haloAt.needsUpdate=haloTint.needsUpdate=true
    g.instanceCount=count
    glow.instanceCount=glows
    halos.visible=glows>0||first
    area.value.set(cx,cz,0,1)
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
