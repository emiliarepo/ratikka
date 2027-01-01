import {DoubleSide,type Material} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,abs,attribute,cameraPosition,dFdx,dFdy,clamp,cross,dot,float,floor,fract,fwidth,length,max,min,mix,mod,normalize,positionWorld,smoothstep,sqrt,step,varying,vec2,vec3,vec4} from 'three/tsl'
import {grain,speck} from '../../../render/gpu/grain.js'
import {lampLit} from '../../../render/lamplight.js'
import {ink} from '../../../render/dress.js'
import {initialLevel} from '../../../render/levels.js'
import {viewing} from '../../../render/rainlight/around.js'
import {rimed} from '../../../render/rime.js'

type F=Node<'float'>
/** Bars, wires and pales stand on one face for each bay. `weave` counts them along and up, and says how much of its room each fills. */
const weave=attribute<'vec4'>('weave','vec4')
/** How much of the room of a bar a point of the picture takes, from which on a veil draws them. */
const FINE=.3
/** That for the picture that is drawn now. In the views for mirrors all of it is a veil, which has no depth. Cut out, a netting close to the eye stood there like a wall, and the wet
 * road behind it mirrored a dark fence in place of the lit shops. */
const fine=viewing.oneMinus().mul(FINE)

/** The share of a point that the bars fill, however small they are, its part in one bar, and how much of what is seen are the narrow sides of boards.
 * A round bar looks as wide from everywhere, so seen at a slant it hides more. A board shows its side in the gap. */
const cover=Fn(()=>{
  const cells=weave.xy,point=fwidth(cells).max(1e-5).toVar(),wide=point.mul(1.3).toVar()
  const face=normalize(cross(dFdx(positionWorld),dFdy(positionWorld))),slant=abs(dot(face,normalize(cameraPosition.sub(positionWorld)))).max(.12).toVar()
  const share=(x:F,fill:F,w:F)=>{
    // Bars stand in the middle of their room.
    const filled=(at:F)=>floor(at).mul(fill).add(min(fract(at),fill)),from=x.add(fill.sub(1).mul(.5))
    return clamp(filled(from.add(w.mul(.5))).sub(filled(from.sub(w.mul(.5)))).div(w),0,1)
  }
  const board=step(.5,weave.z).toVar(),side=sqrt(slant.mul(slant).oneMinus().max(0)).div(slant).mul(DEEP)
  const front=share(cells.x,weave.z,wide.x).toVar(),up=share(cells.x,clamp(mix(weave.z.div(slant),weave.z.add(side),board),0,1),wide.x).toVar()
  const across=share(cells.y,weave.w,wide.y)
  return vec3(clamp(up.oneMinus().mul(across.oneMinus()).oneMinus(),0,1),point.x,clamp(up.sub(front),0,1).div(up.max(.01)).mul(board))
})
/** The thickness of a board, as a share of the room it has. */
const DEEP=.16
const wood=(edge:F)=>ink.mul(edge.mul(-.6).add(1)).mul(mix(float(1),speck(vec2(floor(weave.x),3)).mul(.24).add(.86),step(.5,weave.z)))
// In the shade of a street the bars and wires are too thin for the map of the sun. Their posts and rails show there.
const shades=step(.5,weave.z).mul(step(abs(fract(weave.x).sub(.5)),weave.z.mul(.5))).greaterThan(.5)

const veil=()=>({side:DoubleSide,vertexColors:true,transparent:true,depthWrite:false,forceSinglePass:true,roughness:.7} as const)
/** All of it as an even veil. Phones have nothing else. */
export function veiled():Material{
  const seen=cover().toVar()
  return Object.assign(lampLit(veil()),{colorNode:vec4(wood(seen.z),seen.x),vertexColors:false})
}
/** On High and Ultra bars close by are cut out, with a depth and a shadow of their own, and `beyond` draws the others. */
export function cut():Material{
  const seen=cover().toVar()
  return Object.assign(lampLit({side:DoubleSide,vertexColors:true,alphaToCoverage:true,roughness:.7}),
    {colorNode:vec4(wood(seen.z),seen.x.mul(step(seen.y,fine))),maskShadowNode:shades,vertexColors:false})
}
export function beyond():Material{
  const seen=cover().toVar()
  return Object.assign(lampLit(veil()),{colorNode:vec4(wood(seen.z),seen.x.mul(step(seen.y,fine).oneMinus())),vertexColors:false})
}

/** What a garden wall is made of, in the third number of `wall`. The others are metres along it and up from its foot. */
export const PLASTER=0,BLOCKS=1,BRICKS=2,CAST=3,COPING=4
export function garden():Material{
  const at=varying(attribute<'vec3'>('wall','vec3'))
  const colour=Fn(()=>{
    const one=float(1),p=at.xy,style=at.z,is=(n:number)=>step(n-.5,style).mul(step(style,n+.5))
    const point=max(.0001,length(fwidth(p))).toVar(),near=(size:number)=>one.sub(smoothstep(size*.2,size,point))
    const stone=is(BLOCKS).toVar(),brick=is(BRICKS).toVar(),cast=is(CAST).toVar(),cap=is(COPING).toVar()
    const jointed=stone.add(brick).add(cap)
    const span=mix(mix(mix(vec2(2.4,9),vec2(.62,.27),stone),vec2(.27,.075),brick),vec2(1.1,9),cap).toVar(),cell=p.div(span).toVar()
    const row=floor(cell.y)
    cell.x.addAssign(mix(mod(row,2).mul(.5),speck(vec2(row,7)),stone).mul(stone.add(brick)))
    const tint=speck(floor(cell)).sub(.5),stain=grain(p.mul(vec2(1.7,.6))).sub(.5),fine=grain(p.mul(31)).sub(.5).mul(near(.05))
    const edge=float(.5).sub(abs(fract(cell).sub(.5))).mul(span),joint=min(edge.x,edge.y.add(cap.add(cast).mul(9)))
    const wide=mix(float(.006),float(.014),stone),seam=one.sub(smoothstep(wide.mul(.4),wide.add(point.mul(.6)),joint)).mul(jointed.add(cast.mul(.7))).mul(near(.09))
    // Rain splashes earth against the foot and runs down from the coping.
    const foot=one.sub(smoothstep(.02,.34,p.y.add(stain.mul(.3)))).mul(one.sub(cap))
    const face=ink.mul(tint.mul(mix(mix(float(0),float(.46),stone.add(cap.mul(.4))),float(.42),brick)).add(1).add(stain.mul(.24)).add(fine.mul(.2)))
      .mul(mix(vec3(1),vec3(.62,.62,.6),foot)).mul(one.sub(seam.mul(brick.oneMinus()).mul(.42)))
    // Mortar is lighter and greyer than the bricks.
    return mix(face,vec3(.27,.255,.23),seam.mul(brick).mul(.7))
  })()
  return Object.assign(lampLit({roughness:.9}),{colorNode:initialLevel.compact?colour:rimed(colour,.8),vertexColors:false})
}
