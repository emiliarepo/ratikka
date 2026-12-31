import {HalfFloatType,NoColorSpace,RGBAFormat,type Data3DTexture,type PerspectiveCamera} from 'three'
import {Storage3DTexture as Grid,type Node,type TextureNode} from 'three/webgpu'
import {Fn,If,Loop,clamp,dot,exp,exp2,float,globalId,int,length,max,min,mix,pow,smoothstep,sqrt,texture3D,textureStore,uint,uvec3,vec2,vec3,vec4} from 'three/tsl'
import type {Clouds} from '../clouds.js'
import type {Display} from '../gpu/display.js'
import {matrix,number} from '../gpu/nodes.js'
import {initialLevel} from '../levels.js'
import {rimmed} from '../sky.js'
import {storm} from '../storm.js'
import {besides,softSun} from '../gpu/passes.js'
import type {SkyUniforms} from '../weather.js'
import type {Cover} from './cover.js'
import type {Space} from './space.js'
import type {OpticsUniforms} from './steps.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

/** Cells across, up and away from the eye, and the metres that they cover. */
const WIDE=160,HIGH=90,DEEP=64,GROUP=8
const MISTY=260

/** The even haze of the city, which the last pass lays over everything: how thick it is up to `reach` metres, and how much less higher up. */
export const evenHaze=(reach:F)=>max(0,reach.sub(5)).mul(smoothstep(12,155,reach)),HAZE_UP=27
/** What the sun gives that haze on Ultra: all of it in the open, and nothing in the shade of a street. `way` is the look in the world. */
export const sunnyHaze=(sky:SkyUniforms,way:V3,facing:F)=>
  mix(rimmed(sky,way.mul(vec3(1,0,1)),sky.airTint),sky.sunlight,sky.lowSun.mul(pow(facing,6).mul(.58).add(pow(facing,20).mul(.28))))
/** Metres of that haze that know their shade. */
export const KNOWN=MISTY

/** The air between the eye and the city, in a coarse grid that follows the view. One walk away from the eye adds up what
 * the sun lights in each cell, and how much of the view low mist leaves. Of the even haze of the whole city it has only what the sun
 * adds: the sky already has that haze, and the last pass gives it to everything else. The last pass looks up its pixel
 * once. Sunbeams end where a house stands in the sun, and low mist lies on the water. The glow around lamps
 * comes from lamps.ts alone: a cell is wider than a lamp. */
export function createMist(display:Display,{ray}:Pick<Space,'ray'>,sky:SkyUniforms,u:OpticsUniforms,clouds:Clouds,
  maps:{sun:TextureNode;distantSun:TextureNode},cover?:Cover){
  const grid=new Grid(WIDE,HIGH,DEEP)
  Object.assign(grid,{name:'Air',type:HalfFloatType,format:RGBAFormat,colorSpace:NoColorSpace,generateMipmaps:false})
  const toWorld=matrix(),low=number(),steam=sky.steam
  const {sunlight,airTint,night,lowSun,banks,cloudPhase}=sky
  const inside=(q:V3)=>{const e=min(q,vec3(1).sub(q)).toVar();return min(e.x,min(e.y,e.z))}

  const walk=Fn(()=>{
    const cell=globalId.xy.toVar(),uv=vec2(cell).add(.5).div(vec2(WIDE,HIGH)),view=ray(uv).toVar(),long=length(view).toVar(),way=view.div(long).toVar()
    const facing=max(dot(way,u.sunEye),0).toVar()
    const haze=lowSun.mul(pow(facing,6).mul(.58).add(pow(facing,20).mul(.28))).toVar()
    const near=pow(facing,4).mul(.009).add(pow(facing,24).mul(.115)).mul(u.scattering).toVar(),far=pow(facing,3).mul(.012).add(pow(facing,16).mul(.1)).mul(u.scattering).toVar()
    const start=u.sunClip.mul(vec4(0,0,0,1)).xyz.toVar(),along=u.sunClip.mul(vec4(way,0)).xyz.toVar()
    const start2=u.distantClip.mul(vec4(0,0,0,1)).xyz.toVar(),along2=u.distantClip.mul(vec4(way,0)).xyz.toVar()
    const eye=toWorld.mul(vec4(0,0,0,1)).xyz.toVar(),out=toWorld.mul(vec4(way,0)).xyz.toVar()
    const gathered=vec3(0).toVar(),left=float(1).toVar(),before=float(0).toVar()
    const gold=initialLevel.passes===3?sunnyHaze(sky,out,facing).sub(sky.airShade).toVar():undefined,dim=float(0).toVar()
    Loop(DEEP,({i}:{i:Node<'int'>})=>{
      const w=float(i).add(.5).div(DEEP).toVar(),t=w.mul(w).mul(MISTY).mul(long).toVar(),span=t.sub(before).toVar(),mid=before.add(span.mul(.5)).toVar()
      const p=eye.add(out.mul(mid)).toVar(),lit=float(0).toVar()
      before.assign(t)
      If(u.scattering.greaterThan(0),()=>{
        // Two places in each cell, so that thin shadows do not come and go.
        for(const k of [.25,.75]){
          const at=t.sub(span.mul(k)).toVar(),q=start.add(along.mul(at)).toVar(),share=float(1).toVar()
          const aside=besides(float(i).add(k).mul(2)).toVar()
          If(inside(q).greaterThan(0),()=>{share.assign(softSun(maps.sun,q,u.sunMetre,aside))}).ElseIf(u.distant.greaterThan(0),()=>{
            const s=start2.add(along2.mul(at)).toVar()
            If(inside(s).greaterThan(0),()=>{share.assign(softSun(maps.distantSun,s,u.distantMetre,aside))})
          })
          lit.addAssign(share.mul(.5))
        }
      })
      const thick=float(0).toVar()
      If(low.greaterThan(0),()=>{
        // Banks of mist on the water and in low places, drifting with the wind.
        const rolls=clouds.grain(p.mul(vec3(.011,.03,.011)).add(vec3(cloudPhase.mul(.011),0,cloudPhase.mul(.004))))
        thick.addAssign(low.mul(exp(max(0,p.y.sub(.2)).div(-4.5))).mul(smoothstep(.36,.62,rolls)))
        // None drifts into a station hall by the sea.
        if(cover)thick.mulAssign(cover.open(p))
      })
      // Where a wall of water hits the street its drops burst into a haze that reaches to the knees.
      If(storm.pour.greaterThan(0),()=>{
        const gusts=clouds.grain(p.mul(vec3(.05,.03,.05)).sub(vec3(cloudPhase.mul(.05),0,cloudPhase.mul(.03))))
        thick.addAssign(storm.pour.mul(.085).mul(exp(max(0,p.y.sub(storm.foot)).div(-.8))).mul(smoothstep(.25,.75,gusts)))
        if(cover)thick.mulAssign(cover.open(p))
      })
      // Warm asphalt smokes after a downpour: thin wisps that rise from the street and are gone above the heads.
      If(steam.greaterThan(0),()=>{
        const wisps=clouds.grain(p.mul(vec3(.071,.045,.071)).sub(vec3(cloudPhase.mul(.012),cloudPhase.mul(.05),cloudPhase.mul(.005))))
        thick.addAssign(steam.mul(.017).mul(exp(max(0,p.y.sub(storm.foot)).div(-1.7))).mul(smoothstep(.47,.72,wisps)))
        if(cover)thick.mulAssign(cover.open(p))
      })
      const lost=float(1).sub(exp(thick.mul(span).negate())).toVar()
      const glow=mix(airTint,sunlight,haze.mul(lit)).mul(lost).toVar()
      glow.addAssign(sunlight.mul(lit).mul(span).mul(near.mul(exp(mid.div(-31))).div(31).add(far.mul(exp(mid.div(-190))).div(190))))
      // The haze of a low sun is gold only where the sun falls into it. All of it was, and in January a wall in the shade stood behind a veil of peach.
      if(gold)If(u.scattering.greaterThan(0),()=>{
        const thicker=evenHaze(t).sub(evenHaze(mid.mul(2).sub(t))).mul(sky.air).mul(exp2(max(0,p.y).div(-HAZE_UP))).max(0).toVar()
        glow.addAssign(gold.mul(lit).mul(exp(dim.negate()).mul(float(1).sub(exp(thicker.negate())))))
        dim.addAssign(thicker)
      })
      gathered.addAssign(glow.mul(left))
      left.mulAssign(float(1).sub(lost))
      textureStore(grid,uvec3(cell.x,cell.y,uint(i)),vec4(gathered,left)).toStack()
    })
  })().compute([WIDE/GROUP,Math.ceil(HIGH/GROUP),1] as unknown as number,[GROUP,GROUP,1])
  walk.setName('Air')

  const read=texture3D(grid as unknown as Data3DTexture) as unknown as {sample(at:V3):{level(l:F):Node<'vec4'>}}
  /** Light that the air adds, and in W the share of the view that is left, up to `z` metres into the picture. */
  const through=(uv:V2,z:F)=>read.sample(vec3(uv,sqrt(min(z,MISTY).div(MISTY)))).level(float(0))
  function update(camera:PerspectiveCamera){
    const early=lowSun.value*(1-night.value)
    low.value=(.031-.021*sky.snow.value)*banks.value+.012*early*(.35+.65*sky.snow.value)
    if(low.value<.0004)low.value=0
    if(u.scattering.value<=0&&low.value<=0&&steam.value<=0&&storm.pour.value<=0)return false
    toWorld.value.copy(camera.matrixWorld)
    display.compute(walk)
    return true
  }
  return {update,through,dispose(){grid.dispose();walk.dispose()}}
}
export type Mist=ReturnType<typeof createMist>
