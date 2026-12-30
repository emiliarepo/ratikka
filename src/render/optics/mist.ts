import {HalfFloatType,NoColorSpace,RGBAFormat,type Data3DTexture,type PerspectiveCamera} from 'three'
import {Storage3DTexture as Grid,type Node,type TextureNode} from 'three/webgpu'
import {Break,Fn,If,Loop,ceil,clamp,dot,exp,float,floor,globalId,instancedArray,int,ivec2,length,max,min,mix,pow,smoothstep,sqrt,texture3D,textureStore,uint,uvec3,vec2,vec3,vec4} from 'three/tsl'
import type {Clouds} from '../clouds.js'
import type {Display} from '../gpu/display.js'
import {matrix,number} from '../gpu/nodes.js'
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

/** The air between the eye and the city, in a coarse grid that follows the view. One walk away from the eye adds up what
 * the sun lights in each cell, and how much of the view low mist leaves. The even haze of the whole city is not in
 * it: the sky already has that haze, and the last pass gives it to everything else. The last pass looks up its pixel
 * once. Sunbeams end where a house stands in the sun, and low mist lies on the water. The glow around lamps
 * comes from lamps.ts alone: a cell is wider than a lamp. */
export function createMist(display:Display,{ray,range,size}:Pick<Space,'ray'|'range'|'size'>,sky:SkyUniforms,u:OpticsUniforms,clouds:Clouds,
  maps:{sun:TextureNode;distantSun:TextureNode},cover?:Cover){
  const grid=new Grid(WIDE,HIGH,DEEP)
  Object.assign(grid,{name:'Air',type:HalfFloatType,format:RGBAFormat,colorSpace:NoColorSpace,generateMipmaps:false})
  const cellMax=instancedArray(WIDE*HIGH,'float')
  const toWorld=matrix(),low=number(),steam=sky.steam
  const {sunlight,airTint,night,lowSun,banks,cloudPhase}=sky
  const inside=(q:V3)=>{const e=min(q,vec3(1).sub(q)).toVar();return min(e.x,min(e.y,e.z))}

  // Conservative farthest visible depth inside each 160x90 cell of `range`.
  // `range` counts rows from the top, while `grid` counts `cell.y` from the bottom.
  const depthMax=Fn(()=>{
    const cell=globalId.xy.toVar()
    If(cell.x.lessThan(uint(WIDE)).and(cell.y.lessThan(uint(HIGH))),()=>{
      const cx=float(cell.x),cy=float(cell.y),sx=size.x,sy=size.y
      const x0=int(clamp(floor(cx.mul(sx).div(WIDE)),0,sx.sub(1))).toVar()
      const x1=int(clamp(ceil(cx.add(1).mul(sx).div(WIDE)),1,sx)).toVar()
      const y0=int(clamp(floor(float(HIGH-1).sub(cy).mul(sy).div(HIGH)),0,sy.sub(1))).toVar()
      const y1=int(clamp(ceil(float(HIGH).sub(cy).mul(sy).div(HIGH)),1,sy)).toVar()
      const farthest=float(0).toVar()
      Loop({start:y0,end:y1,type:'int'},{start:x0,end:x1,type:'int'},({i:py,j:px})=>{
        If(farthest.greaterThanEqual(MISTY),()=>{Break()})
        const z=(range.load(ivec2(px,py)) as unknown as Node<'vec4'>).r
        farthest.assign(max(farthest,z))
      })
      cellMax.element(int(cell.y).mul(WIDE).add(int(cell.x))).assign(min(farthest,MISTY))
    })
  })().compute([WIDE/GROUP,Math.ceil(HIGH/GROUP),1] as unknown as number,[GROUP,GROUP,1])
  depthMax.setName('Air, depth')

  const walk=Fn(()=>{
    const cell=globalId.xy.toVar()
    If(cell.x.lessThan(uint(WIDE)).and(cell.y.lessThan(uint(HIGH))),()=>{
      const uv=vec2(cell).add(.5).div(vec2(WIDE,HIGH)),view=ray(uv).toVar(),long=length(view).toVar(),way=view.div(long).toVar()
      // Include all 8 neighbours so trilinear reads from adjacent pixels never sample uncomputed slices.
      const cx=float(cell.x),cy=float(cell.y),maxZ=float(0).toVar()
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        const nx=int(clamp(cx.add(dx),0,WIDE-1)),ny=int(clamp(cy.add(dy),0,HIGH-1))
        maxZ.assign(max(maxZ,cellMax.element(ny.mul(WIDE).add(nx))))
      }
      const lastSlice=int(min(float(DEEP-1),ceil(sqrt(min(maxZ,float(MISTY)).div(MISTY)).mul(DEEP).add(.5)))).toVar()
      const facing=max(dot(way,u.sunEye),0).toVar()
      const wantsSun=u.scattering.greaterThan(0).and(facing.greaterThan(0)).toVar()
      const haze=lowSun.mul(pow(facing,6).mul(.58).add(pow(facing,20).mul(.28))).toVar()
      const near=pow(facing,4).mul(.009).add(pow(facing,24).mul(.115)).mul(u.scattering).toVar(),far=pow(facing,3).mul(.012).add(pow(facing,16).mul(.1)).mul(u.scattering).toVar()
      const start=u.sunClip.mul(vec4(0,0,0,1)).xyz.toVar(),along=u.sunClip.mul(vec4(way,0)).xyz.toVar()
      const start2=u.distantClip.mul(vec4(0,0,0,1)).xyz.toVar(),along2=u.distantClip.mul(vec4(way,0)).xyz.toVar()
      const eye=toWorld.mul(vec4(0,0,0,1)).xyz.toVar(),out=toWorld.mul(vec4(way,0)).xyz.toVar()
      const gathered=vec3(0).toVar(),left=float(1).toVar(),before=float(0).toVar()
      Loop(DEEP,({i}:{i:Node<'int'>})=>{
        If(i.greaterThan(lastSlice),()=>{Break()})
        const w=float(i).add(.5).div(DEEP).toVar(),t=w.mul(w).mul(MISTY).mul(long).toVar(),span=t.sub(before).toVar(),mid=before.add(span.mul(.5)).toVar()
        const p=eye.add(out.mul(mid)).toVar(),lit=float(0).toVar()
        before.assign(t)
        If(wantsSun,()=>{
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
        gathered.addAssign(glow.mul(left))
        left.mulAssign(float(1).sub(lost))
        textureStore(grid,uvec3(cell.x,cell.y,uint(i)),vec4(gathered,left)).toStack()
      })
    })
  })().compute([WIDE/GROUP,Math.ceil(HIGH/GROUP),1] as unknown as number,[GROUP,GROUP,1])
  walk.setName('Air')
  const depthAndWalk=[depthMax,walk]

  const read=texture3D(grid as unknown as Data3DTexture) as unknown as {sample(at:V3):{level(l:F):Node<'vec4'>}}
  /** Light that the air adds, and in W the share of the view that is left, up to `z` metres into the picture. */
  const through=(uv:V2,z:F)=>read.sample(vec3(uv,sqrt(min(z,MISTY).div(MISTY)))).level(float(0))
  function update(camera:PerspectiveCamera){
    const early=lowSun.value*(1-night.value)
    low.value=(.031-.021*sky.snow.value)*banks.value+.012*early*(.35+.65*sky.snow.value)
    if(low.value<.0004)low.value=0
    if(u.scattering.value<=0&&low.value<=0&&steam.value<=0&&storm.pour.value<=0)return false
    toWorld.value.copy(camera.matrixWorld)
    display.compute(depthAndWalk)
    return true
  }
  return {update,through,dispose(){grid.dispose();depthMax.dispose();walk.dispose();(cellMax.value as unknown as {dispose?():void}).dispose?.()}}
}
export type Mist=ReturnType<typeof createMist>
