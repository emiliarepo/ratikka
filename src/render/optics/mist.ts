import {HalfFloatType,NoColorSpace,RGBAFormat,type Data3DTexture,type PerspectiveCamera} from 'three'
import {Storage3DTexture as Grid,type Node,type TextureNode} from 'three/webgpu'
import {Fn,If,Loop,clamp,cos,dot,exp,float,floor,fract,globalId,int,inverseSqrt,ivec2,length,max,min,mix,pow,sin,smoothstep,sqrt,step,texture3D,textureStore,uint,uvec3,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {WINDOW} from '../gpu/lamplight.js'
import {matrix,number} from '../gpu/nodes.js'
import type {SkyUniforms} from '../weather.js'
import type {Cover} from './cover.js'
import type {Space} from './space.js'
import type {OpticsUniforms} from './steps.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

/** Glow piles up along a street of lamps. This holds it back, so that the houses at the end still show. */
const DAZZLE=.9
/** Cells across, up and away from the eye, and the metres that they cover. */
const WIDE=160,HIGH=90,DEEP=64,GROUP=8
const MISTY=260

/** The air between the eye and the city, in a coarse grid that follows the view. One walk away from the eye adds up what
 * the sun and the lamps light in each cell, and how much of the view low mist leaves. The even haze of the whole city is not in
 * it: the sky already has that haze, and the last pass gives it to everything else. The last pass looks up its pixel
 * once. Sunbeams end where a house stands in the sun, lamps glow in fog, and low mist lies on the water. */
export function createMist(display:Display,{ray}:Pick<Space,'ray'>,sky:SkyUniforms,u:OpticsUniforms,banks:Data3DTexture,
  maps:{sun:TextureNode;distantSun:TextureNode},cover?:Cover){
  const grid=new Grid(WIDE,HIGH,DEEP)
  Object.assign(grid,{name:'Air',type:HalfFloatType,format:RGBAFormat,colorSpace:NoColorSpace,generateMipmaps:false})
  const toWorld=matrix(),low=number(),lampAir=number()
  const {sunlight,airTint,night,lowSun,mist,cloudPhase}=sky,reversed=!!display.reversedDepthBuffer
  /** The share of the sun that reaches a place. A compute shader has no filter for shadows, so four texels are weighed here. */
  const sunAt=(map:TextureNode,at:V3)=>{
    const size=vec2(map.size(int(0) as unknown as Node) as unknown as V2).toVar(),q=vec2(at.x,float(1).sub(at.y)).mul(size).sub(.5).toVar(),base=floor(q).toVar(),f=fract(q).toVar()
    const lit=(x:number,y:number)=>{
      const d=map.load(ivec2(clamp(base.add(vec2(x,y)),vec2(0),size.sub(1)))) as unknown as Node<'vec4'>
      return reversed?step(d.r,at.z):step(at.z,d.r)
    }
    return mix(mix(lit(0,0),lit(1,0),f.x),mix(lit(0,1),lit(1,1),f.x),f.y)
  }
  const inside=(q:V3)=>{const e=min(q,vec3(1).sub(q)).toVar();return min(e.x,min(e.y,e.z))}
  const bank=texture3D(banks) as unknown as {sample(at:V3):{level(l:F):{r:F}}}

  const walk=Fn(()=>{
    const cell=globalId.xy.toVar(),uv=vec2(cell).add(.5).div(vec2(WIDE,HIGH)),view=ray(uv).toVar(),long=length(view).toVar(),way=view.div(long).toVar()
    const facing=max(dot(way,u.sunEye),0).toVar()
    const haze=lowSun.mul(pow(facing,6).mul(.58).add(pow(facing,20).mul(.28))).toVar()
    const near=pow(facing,4).mul(.009).add(pow(facing,24).mul(.115)).mul(u.scattering).toVar(),far=pow(facing,3).mul(.012).add(pow(facing,16).mul(.1)).mul(u.scattering).toVar()
    const start=u.sunClip.mul(vec4(0,0,0,1)).xyz.toVar(),along=u.sunClip.mul(vec4(way,0)).xyz.toVar()
    const start2=u.distantClip.mul(vec4(0,0,0,1)).xyz.toVar(),along2=u.distantClip.mul(vec4(way,0)).xyz.toVar()
    const eye=toWorld.mul(vec4(0,0,0,1)).xyz.toVar(),out=toWorld.mul(vec4(way,0)).xyz.toVar()
    const gathered=vec3(0).toVar(),lamplit=vec3(0).toVar(),left=float(1).toVar(),before=float(0).toVar()
    Loop(DEEP,({i}:{i:Node<'int'>})=>{
      const w=float(i).add(.5).div(DEEP).toVar(),t=w.mul(w).mul(MISTY).mul(long).toVar(),span=t.sub(before).toVar(),mid=before.add(span.mul(.5)).toVar()
      const p=eye.add(out.mul(mid)).toVar(),lit=float(0).toVar()
      before.assign(t)
      If(u.scattering.greaterThan(0),()=>{
        // Two places in each cell, so that thin shadows do not come and go.
        for(const k of [.25,.75]){
          const at=t.sub(span.mul(k)).toVar(),q=start.add(along.mul(at)).toVar(),share=float(1).toVar()
          If(inside(q).greaterThan(0),()=>{share.assign(sunAt(maps.sun,q))}).ElseIf(u.distant.greaterThan(0),()=>{
            const s=start2.add(along2.mul(at)).toVar()
            If(inside(s).greaterThan(0),()=>{share.assign(sunAt(maps.distantSun,s))})
          })
          lit.addAssign(share.mul(.5))
        }
      })
      const thick=float(0).toVar()
      If(low.greaterThan(0),()=>{
        // Banks of mist on the water and in low places, drifting with the wind.
        const rolls=bank.sample(p.mul(vec3(.011,.03,.011)).add(vec3(cloudPhase.mul(.011),0,cloudPhase.mul(.004)))).level(float(0)).r
        thick.addAssign(low.mul(exp(max(0,p.y.sub(.2)).div(-4.5))).mul(smoothstep(.36,.62,rolls)))
        // None drifts into a station hall by the sea.
        if(cover)thick.mulAssign(cover.open(p))
      })
      const lost=float(1).sub(exp(thick.mul(span).negate())).toVar()
      const glow=mix(airTint,sunlight,haze.mul(lit)).mul(lost).toVar()
      glow.addAssign(sunlight.mul(lit).mul(span).mul(near.mul(exp(mid.div(-31))).div(31).add(far.mul(exp(mid.div(-190))).div(190))))
      If(lampAir.greaterThan(0),()=>{
        const lamps=vec3(0).toVar()
        display.lamps?.around(p,(place,light)=>{
          const delta=place.xyz.sub(p).toVar(),d=dot(delta,delta).toVar(),reach=floor(place.w).div(16),share=max(0,float(1).sub(d.div(reach.mul(reach)))).toVar()
          const l=delta.mul(inverseSqrt(max(d,.0001))).toVar(),shape=smoothstep(-.2,.52,l.y).mul(.7).add(.3).toVar()
          If(light.w.greaterThan(0),()=>{
            const pane=light.w.greaterThan(WINDOW),turn=light.w.sub(pane.select(4+WINDOW,4)),ahead=l.x.mul(sin(turn)).add(l.z.mul(cos(turn))).negate()
            // A headlight has the power of a floodlight, but little of that scatters back.
            shape.assign(pane.select(smoothstep(.02,.7,ahead).mul(.3),smoothstep(.8,.99,ahead).mul(.012)))
          })
          // A cell cannot show a lamp that is smaller than itself.
          lamps.addAssign(light.rgb.mul(share.mul(share).mul(shape).div(d.add(span.mul(span).mul(.12)).add(.3))))
        })
        lamplit.addAssign(lamps.mul(left).mul(lampAir).mul(span).mul(exp(mid.div(-110))))
      })
      gathered.addAssign(glow.mul(left))
      left.mulAssign(float(1).sub(lost))
      textureStore(grid,uvec3(cell.x,cell.y,uint(i)),vec4(gathered.add(lamplit.div(dot(lamplit,vec3(.21,.72,.07)).mul(DAZZLE).add(1))),left)).toStack()
    })
  })().compute([WIDE/GROUP,Math.ceil(HIGH/GROUP),1] as unknown as number,[GROUP,GROUP,1])
  walk.setName('Air')

  const read=texture3D(grid as unknown as Data3DTexture) as unknown as {sample(at:V3):{level(l:F):Node<'vec4'>}}
  /** Light that the air adds, and in W the share of the view that is left, up to `z` metres into the picture. */
  const through=(uv:V2,z:F)=>read.sample(vec3(uv,sqrt(min(z,MISTY).div(MISTY)))).level(float(0))
  function update(camera:PerspectiveCamera,lamps:number){
    toWorld.value.copy(camera.matrixWorld)
    lampAir.value=display.lamps?.lit.value?lamps:0
    const early=lowSun.value*(1-night.value)
    low.value=.05*mist.value+.012*early*(.35+.65*sky.snow.value)
    if(low.value<.0004)low.value=0
    display.compute(walk)
  }
  return {update,through,dispose(){grid.dispose();walk.dispose()}}
}
export type Mist=ReturnType<typeof createMist>
