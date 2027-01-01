import type {Node} from 'three/webgpu'
import {Fn,If,abs,dot,float,fract,max,mix,select,smoothstep,vec2,vec3,vec4} from 'three/tsl'
import {colour,number} from '../gpu/nodes.js'
import {lightFrom} from '../gpu/surroundings.js'
import {LEAF} from '../optics/lumps.js'
import {cityTree} from '../optics/rays.js'
import {passerOn,sideOf} from './passers.js'
import {skyAt,skySeen,sunReaches,tones} from './shaders.js'
import {LONGEST} from './walked.js'
import type {SkyUniforms} from '../weather.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** 1 while the triangles of the city are on the graphics card, and what a white wall that faces the sun gives back of it. That is the
 * lamp which lights the houses themselves. The tone of the sun in the sky has a fifth of its strength, and walls in the lacquer stood in the shade. */
export const planted=number(),sunbeam=colour(),indoors=number()
/** The sky of the stage, whose picture has the clouds of the moment. */
export const above:{sky?:SkyUniforms}={}
/** The light of the street and of the sun on a place `q` that faces `n`. */
const falling=(q:V3,n:V3):V3=>{
  const around=lightFrom(q.add(n.mul(.6)),n).toVar(),sun=max(0,dot(n,tones.sunDir)).toVar()
  If(sun.greaterThan(0),()=>{sun.mulAssign(sunReaches(q.add(n.mul(.15))))})
  return mix(tones.skyMid.mul(.34),around.rgb,around.w).add(sunbeam.mul(sun))
}
/** What a triangle shows of itself where no view holds it: its paint in the sun and in the light of the street, with rows of windows on a wall. Those
 * are only a darker shade of the same wall, as nobody knows where its real ones are, and pale ones beside them looked like a second house. */
const ownLook=(q:V3,n:V3,paint:Node<'vec4'>):V3=>{
  const crown=paint.w.lessThan(LEAF+.5),wall=abs(n.y).lessThan(.3).and(paint.w.greaterThanEqual(0))
  const albedo=select(crown,vec3(.05,.075,.028),select(paint.w.lessThan(0),vec3(.17,.165,.155),paint.rgb.mul(.8))).toVar()
  const light=albedo.mul(falling(q,n)).toVar()
  If(wall,()=>{
    const bay=vec2(q.x.mul(n.z).sub(q.z.mul(n.x)).div(2.9),q.y.div(3.3)),edge=abs(fract(bay).sub(.5))
    light.mulAssign(smoothstep(.17,.25,edge.x).oneMinus().mul(smoothstep(.24,.32,edge.y).oneMinus()).mul(.62).oneMinus())
  })
  return light
}
/** What the ray `r` from `p` meets among the triangles of the city: its light, and the metres to it, below zero for a crown. The light of a passing vehicle
 * is whole, so its metres are 0. Past the last triangles there is the sky, `LONGEST` metres off. */
export const streetMet=Fn(([p,r]:[V3,V3])=>{
  const out=vec4(0).toVar(),{strike,shapeAt}=cityTree(),{metres,found}=strike(p,r,float(LONGEST),float(.5)),passer=passerOn(p,r,metres).toVar()
  If(passer.y.greaterThan(-.5),()=>{
    const q=p.add(r.mul(passer.x)).toVar(),{paint,normal,rail}=sideOf(passer.y,q),light=paint.rgb.mul(falling(q,normal)).toVar()
    const pane=skyAt(tones,normal.add(vec3(0,.3,0)).normalize()).mul(.16).add(vec3(.9,.72,.48).mul(indoors).mul(select(rail,1,0)))
    out.assign(vec4(mix(light,pane,paint.w),0))
  }).ElseIf(found.greaterThanEqual(0),()=>{
    const {normal,paint}=shapeAt(found,r)
    out.assign(vec4(ownLook(p.add(r.mul(metres)).toVar(),normal,paint),metres.max(.1).mul(select(paint.w.lessThan(LEAF+.5),-1,1))))
  }).Else(()=>{out.assign(vec4(above.sky?skySeen(above.sky,r):skyAt(tones,r),LONGEST))})
  return out
})
