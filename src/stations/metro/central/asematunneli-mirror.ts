import {Mesh,MeshBasicMaterial,type Group} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,abs,clamp,cross,dFdx,dFdy,dot,exp,float,floor,fract,fwidth,length,max,min,mix,normalize,positionLocal,reflect,select,sign,sin,smoothstep,texture,varying,vec2,vec3} from 'three/tsl'
import {dress,painted} from '../../../render/dress.js'
import {steady} from '../../../render/gpu/nodes.js'
import {batchArtwork} from '../../parts/platforms/finishes.js'
import type {Batch} from '../../parts/platforms/frame.js'
import {fromEye,turned} from '../../parts/platforms/gleam.js'
import {planFrame,steps,UPPER,type XY} from './asematunneli-plan.js'

/** What shines in the passage, seen from above in units of its plan: lamps under the ceiling and lit windows at the walls. */
export interface HallLights {lamps:[from:XY,to:XY][];windows:[from:XY,to:XY][]}
type F=Node<'float'>
type V=Node<'vec3'>
const extent=770,left=200,top=0
const {at:[ax,az],from:[au,av],scale,east,level}=planFrame
/** The heights above the lower floor at which the lamps hang. */
const LAMPS={low:3.18,high:UPPER+2.72}
/** Metres from one slat of the ceiling to the next, and how much of that is slat. */
const PITCH=.12,SLAT=.66

/** Give the only mesh that `batch` leaves in the group another finish. */
function dressed(batch:Batch,group:Group,colour?:()=>V){
  const release=batch.finish(group),mesh=group.children.at(-1)
  if(colour&&mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial)steady(dress(mesh.material,{colorNode:Fn(colour)() as V}))
  return release
}

/** Here in the plan, metres above the lower floor, and the way from the eye. */
const sight=()=>{
  const d=positionLocal.xz.sub(vec2(ax,az)),[ux,uz]=east
  return {at:vec2(dot(d,vec2(ux,uz)),dot(d,vec2(-uz,ux))).div(scale).add(vec2(au,av)),
    h:positionLocal.y.sub(level),way:varying(turned(east,fromEye()))}
}

/** Pale slats below a dark ceiling on one sheet, from west to east or from north to south. The stripes melt into
 * their mean colour before they get narrower than a pixel, so that they do not flicker. */
export function slatSheet(batch:Batch,group:Group,run:'east'|'south'){
  return dressed(batch,group,typeof document==='undefined'?undefined:()=>{
    const {at}=sight(),v=(run==='east'?at.y:at.x).mul(scale/PITCH),w=max(fwidth(v),.002)
    // How much of a pixel the slats cover, exactly.
    const before=(x:F)=>floor(x).mul(SLAT).add(min(fract(x),SLAT))
    const cover=before(v.add(w.mul(.5))).sub(before(v.sub(w.mul(.5)))).div(w)
    return painted.mul(mix(vec3(.2,.185,.165),vec3(1),mix(clamp(cover,0,1),float(SLAT),smoothstep(.12,.55,w))))
  })
}

/** The light of the passage on what `Batch.finish` has just put in the group. */
export function hallShade(group:Group){
  const mesh=group.children.at(-1)
  if(mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial)mesh.material.color.setRGB(.62,.565,.5)
}

/** The polished surfaces of the passage. They mirror its lamps and windows from one small picture, without another pass. */
export function hallMirror(lights:HallLights){
  const picture=typeof document==='undefined'?undefined:batchArtwork(1024,1024,c=>{
    c.fillStyle='#000'
    c.fillRect(0,0,1024,1024)
    c.scale(1024/extent,1024/extent)
    c.translate(-left,-top)
    c.globalCompositeOperation='lighter'
    for(const [list,colour,wide] of [[lights.lamps,'#f00',2.4],[lights.windows,'#0f0',9]] as const){
      c.strokeStyle=colour
      c.lineWidth=wide
      for(const [a,b] of list){c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke()}
    }
  })
  const seen=(at:Node<'vec2'>,blur:F|number)=>(texture(picture!,vec2(at.x.sub(left).div(extent),float(1).sub(at.y.sub(top).div(extent)))) as unknown as {level:(b:F|number)=>Node<'vec4'>}).level(blur)
  const lampsOver=(at:Node<'vec2'>)=>select(at.y.lessThan(steps.north),float(LAMPS.high),float(LAMPS.low))
  /** A polished stone floor. The lamps draw out towards the eye on it. */
  const polish=(plain:()=>V):V=>{
    const {at,h,way}=sight(),ray=normalize(way),down=ray.y.negate().clamp(.05,1)
    const slope=ray.xz.div(down).div(scale),rise=lampsOver(at).sub(h),far=length(way)
    const blur=clamp(far.mul(.1).add(2.1),2.1,3.8)
    let lamps:F=float(0),windows:F=float(0)
    for(const [k,w] of [[.7,.08],[.82,.14],[.93,.2],[1.04,.2],[1.17,.17],[1.33,.13],[1.52,.08]] as const)lamps=lamps.add(seen(at.add(slope.mul(rise).mul(k)),blur).r.mul(w))
    for(const [k,w] of [[.6,.3],[1.2,.4],[1.9,.3]] as const)windows=windows.add(seen(at.add(slope.mul(k)),3).g.mul(w))
    const strength=down.oneMinus().pow(3).mul(.95).add(.15)
    return plain().mul(strength.mul(.45).oneMinus()).add(vec3(.2,.185,.165).mul(strength))
      .add(vec3(1.6,1.48,1.3).mul(lamps).add(vec3(.52,.45,.33).mul(windows)).mul(strength))
  }
  /** Metal sheet: `brushed` spreads what it mirrors, `dents` bend it and `streaks` run down round posts. The colour of the metal is that of the vertices. */
  const metal=(brushed:number,dents:number,streaks:number)=>():V=>{
    const {at,h,way}=sight(),ray=normalize(way)
    const face=normalize(cross(dFdx(way),dFdy(way))),n=face.mul(sign(dot(face,ray)).negate())
    const a=at.x.mul(.74).add(at.y).mul(scale)
    const wave=vec3(sin(a.mul(5.3).add(h.mul(1.7))).add(sin(a.mul(11.9).sub(h.mul(3.1))).mul(.4)),
      sin(h.mul(4.1).add(a.mul(2.3))).add(sin(h.mul(9.7).sub(a.mul(5.9))).mul(.35)),sin(a.mul(3.7).add(h.mul(5.2))))
    const r=normalize(reflect(ray,normalize(n.add(wave.mul(dents)))))
    const up=max(r.y,.06),rise=max(lampsOver(at).sub(h),.1),go=rise.div(up)
    const lamp=seen(at.add(r.xz.mul(go).div(scale)),brushed).r.mul(smoothstep(.03,.2,r.y)).mul(exp(go.mul(-.07)))
    const side=seen(at.add(r.xz.mul(float(3.2).div(scale))),4.5).g.mul(abs(r.y).oneMinus())
    const room=mix(float(.2),float(.62),smoothstep(-.55,.5,r.y)).add(sin(r.x.mul(4.3).add(r.z.mul(2.9)).add(a.mul(.8))).mul(streaks)).add(sin(a.mul(2.1).add(h.mul(.9))).mul(.06))
    const edge=abs(dot(n,ray)).min(1).oneMinus().pow(4)
    return painted.mul(room.mul(h.mul(.16).add(.8)).add(lamp.mul(3.8)).add(side.mul(.9)).add(edge.mul(.35))).add(vec3(1,.95,.86).mul(lamp.mul(.42)))
  }
  const bright=!!picture
  return {
    /** What a floor of its own looks like with the room on it. */
    polish,
    floor:(batch:Batch,group:Group)=>dressed(batch,group,bright?()=>polish(()=>painted):undefined),
    bronze:(batch:Batch,group:Group)=>dressed(batch,group,bright?metal(3.3,.045,.05):undefined),
    steel:(batch:Batch,group:Group)=>dressed(batch,group,bright?metal(4.2,.016,.17):undefined),
    dispose(){picture?.dispose()},
  }
}
