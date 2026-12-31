import type {Texture} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,abs,cameraPosition,dot,float,floor,fract,fwidth,length,max,min,mix,mod,normalWorldGeometry,normalize,positionWorld,property,reflect,smoothstep,step,texture,uv,vec2,vec3} from 'three/tsl'
import {ink} from '../dress.js'
import {lying} from '../materials.js'
import {steelReflection} from '../rainlight/shaders.js'
import {SOAKS,deepened} from '../soak.js'
import {grain,speck} from './grain.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

/** How the slabs in a picture lie: so many in a row and in a column, every other row half a slab on, and the metres that the picture covers. */
export interface Laid {across:number;down:number;bond:boolean;metres?:number}
export const laidIn=(map:Texture|null)=>(map?.userData as {laid?:Laid}|undefined)?.laid

/** Half a joint between two slabs, in metres. */
const JOINT=.0024
const water=property('float','pavingWater'),rained=property('float','pavingRained'),tilt=property('vec2','pavingTilt')

/** What feet and years leave on a floor at `p`: patches trodden pale, chewing gum trodden black, and rings where something was spilt. */
function trodden(p:V2,pixel:F){
  const near=smoothstep(.0035,.012,pixel).oneMinus()
  const wide=grain(p.mul(.7)).mul(.55).add(grain(p.mul(2.9)).mul(.45)).toVar(),fine=grain(p.mul(47)).mul(.6).add(grain(p.mul(173)).mul(.4))
  const cells=p.mul(2.3).toVar(),cell=floor(cells).toVar(),luck=speck(cell).toVar(),other=speck(cell.add(17.3)).toVar()
  const from=fract(cells).sub(vec2(luck.mul(7).fract(),other.mul(5).fract()).mul(.7).add(.15)).div(2.3)
  const round=length(from.mul(vec2(1,other.mul(.5).add(.8)))),gum=smoothstep(.016,.011,round.sub(luck.mul(.004))).mul(step(.45,other)).mul(near)
  const spilt=smoothstep(.62,.85,grain(p.mul(1.13).add(31)).mul(.7).add(grain(p.mul(9)).mul(.3)))
  return {gum,shade:wide.mul(.3).add(.84).mul(mix(float(1),fine.mul(.34).add(.83),near)).mul(spilt.mul(-.24).add(1)),wide}
}
/** Where water stands after rain: where the floor has sunk, and never on paint that lies higher. */
const sunken=(p:V2)=>smoothstep(.6,.68,grain(p.mul(.43).add(3)).mul(.68).add(grain(p.mul(1.9)).mul(.24)).add(grain(p.mul(11)).mul(.08))).mul(rained)
/** Grit that lies there from the first ice until spring. */
function grit(c:V3,p:V2,pixel:F){
  const at=p.mul(105).toVar(),cell=floor(at).toVar(),luck=speck(cell).toVar(),there=step(luck,grain(p.mul(1.7)).mul(.2).add(.03))
  return mix(c,mix(vec3(.1,.095,.09),vec3(.32,.28,.25),luck.mul(61).fract()),there.mul(smoothstep(.45,.25,length(fract(at).sub(.5)))).mul(smoothstep(.003,.008,pixel).oneMinus()).mul(lying).mul(.85))
}

/** Slabs of a drawn floor with joints as narrow as they are. The picture still says which grey each slab has. `tint` is what the material adds to it, and `wet` how much rain has come there. */
export function paving(map:Texture,{across,down,bond,metres=1}:Laid,tint:V3,wet:()=>F):V3{
  return Fn(()=>{
    rained.assign(wet())
    const count=vec2(across,down),at=uv().mul(count).toVar(),row=floor(at.y).toVar()
    if(bond)at.x.addAssign(mod(row,2).mul(-.5))
    const slab=floor(at).toVar(),inside=fract(at).toVar(),size=vec2(metres).div(count),p=positionWorld.xz,pixel=length(fwidth(p)).mul(.7).toVar()
    const middle=vec2(slab.x.add(bond?mod(row,2).mul(.5):float(0)).add(.5),slab.y.add(.35)).div(count)
    const c=texture(map,middle,0).rgb.mul(tint).toVar(),own=speck(slab).toVar(),other=speck(slab.add(7.7)).toVar()
    // Each was cast in another batch, and lies a little askew.
    c.mulAssign(own.mul(.2).add(.9))
    const {gum,shade}=trodden(p,pixel)
    c.mulAssign(shade)
    const edge=min(inside,inside.oneMinus()).mul(size).toVar(),wide=fwidth(uv().mul(metres)).max(1e-5).toVar()
    // Corners break off and joints fill with sand.
    const worn=smoothstep(.72,.9,grain(p.mul(13))).mul(.0022).add(JOINT)
    const line=(e:F,w:F)=>worn.add(w.mul(.5)).sub(e).div(w).clamp(0,1).mul(min(1,worn.mul(2).div(w)))
    const joint=max(line(edge.x,wide.x),line(edge.y,wide.y)).toVar()
    const rim=smoothstep(.016,.004,min(edge.x,edge.y)).mul(smoothstep(.004,.014,pixel).oneMinus())
    c.mulAssign(rim.mul(-.13).add(1))
    c.assign(mix(c,mix(c.mul(.24),vec3(.05,.062,.03),smoothstep(.5,.8,grain(p.mul(2.1).add(9))).mul(.7)),joint.mul(.85)))
    c.assign(mix(c,vec3(.045,.043,.04),gum.mul(.72)))
    c.assign(grit(c,p,pixel))
    water.assign(sunken(p).mul(joint.mul(.3).oneMinus()))
    // Wet stone is darker, most of all where water stands.
    // Joints drink first, and slabs in patches.
    const drunk=mix(rained.mul(smoothstep(.1,.9,rained.add(grain(p.mul(37)).sub(.5).mul(.5)))),smoothstep(0,.3,rained),joint)
    c.assign(deepened(c,drunk.mul(SOAKS.concrete)).mul(water.mul(-.25).add(1)))
    tilt.assign(vec2(own.sub(.5),other.sub(.5)).mul(.022).mul(water.oneMinus()))
    return c
  })()
}
/** What is painted along the edge of a platform. Shoes have worn the paint through, mostly where people board, and it is chipped at the joints. */
export function wornPaint(tint:V3,wet:()=>F):V3{
  return Fn(()=>{
    const c=ink.mul(tint).toVar(),level=smoothstep(.9,.99,abs(normalWorldGeometry.y)).toVar(),p=positionWorld.xz,pixel=length(fwidth(p)).mul(.7).toVar()
    rained.assign(wet());water.assign(0);tilt.assign(vec2(0))
    If(level.greaterThan(0),()=>{
      const {gum,shade,wide}=trodden(p,pixel),bright=smoothstep(.3,.55,ink.r)
      const thin=grain(p.mul(19)).mul(.45).add(grain(p.mul(71)).mul(.3)).add(wide.mul(.45)).toVar()
      const through=smoothstep(.72,.86,thin).mul(bright)
      const worn=mix(c.mul(shade),vec3(.235,.225,.205).mul(shade),through.mul(.72)).toVar()
      worn.assign(mix(worn,vec3(.045,.043,.04),gum.mul(.72)))
      worn.assign(grit(worn,p,pixel))
      c.assign(mix(c,worn,level))
    })
    c.assign(deepened(c,rained.mul(mix(SOAKS.enamel,SOAKS.concrete,level))))
    return c
  })()
}
/** The sky and the station in what water stands there, to add to the light. A thin film on the rest shows a little of them. */
export function standingWater():V3{
  return Fn(()=>{
    const out=vec3(0).toVar(),share=rained.mul(smoothstep(.9,.99,abs(normalWorldGeometry.y))).toVar()
    If(share.greaterThan(.01),()=>{
      const n=normalize(vec3(tilt.x,1,tilt.y)).toVar(),way=normalize(positionWorld.sub(cameraPosition)).toVar(),steep=dot(way,n).negate().clamp(0,1).oneMinus().toVar()
      const fresnel=steep.pow(5).mul(.95).add(.025),ray=reflect(way,n).toVar()
      out.assign(steelReflection(vec3(ray.x,abs(ray.y),ray.z)).mul(fresnel).mul(mix(.34,.95,water)).mul(share))
    })
    return out
  })()
}
