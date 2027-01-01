import type {Node} from 'three/webgpu'
import {Fn,If,abs,dot,float,fract,length,max,min,mix,select,smoothstep,step,vec2,vec3,vec4} from 'three/tsl'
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
/** The light of the street on a place `q` that faces `n`. */
const streetlight=(q:V3,n:V3):V3=>{
  const around=lightFrom(q.add(n.mul(.6)),n).toVar()
  return mix(tones.skyMid.mul(.34),around.rgb,around.w)
}
/** The same and the light of the sun. */
const falling=(q:V3,n:V3):V3=>{
  const sun=max(0,dot(n,tones.sunDir)).toVar()
  If(sun.greaterThan(0),()=>{sun.mulAssign(sunReaches(q.add(n.mul(.15))))})
  return streetlight(q,n).add(sunbeam.mul(sun))
}
/** Where within the patch that a ray stands for its light is taken, as shares of its two sides. No two are equally far along either. */
const SPOTS=[0,4,2,6,1,5,3,7].map((down,across)=>[(across+.5)/8-.5,(down+.5)/8-.5] as const)
/** The longest side of such a patch, in metres. */
const LONG=24
/** From the place `q` on a surface that faces `n` to where the ray `r` from `p` meets that surface. Nothing where there is no such ray. */
const besideOn=(q:V3,n:V3,p:V3,r:V3):V3=>{
  const into=dot(r,n).toVar(),t=dot(q.sub(p),n).div(min(into,-1e-4)).toVar(),side=p.add(r.mul(t)).sub(q).toVar()
  return side.mul(min(1,float(LONG).div(length(side).max(1e-3)))).mul(step(into,-.001)).mul(step(0,t))
}
/** What a triangle shows of itself where no view holds it: its paint in the sun and in the light of the street, with rows of windows on a wall. Those
 * are only a darker shade of the same wall, as nobody knows where its real ones are, and pale ones beside them looked like a second house.
 * `a` and `b` are the sides of the patch that the ray stands for. Along a front seen at a slant that is many metres, with windows and edges of shade in it. The light
 * of one point there made ragged blocks, in other places in each picture. */
const ownLook=(q:V3,n:V3,paint:Node<'vec4'>,a:V3,b:V3):V3=>{
  const crown=paint.w.lessThan(LEAF+.5),wall=abs(n.y).lessThan(.3).and(paint.w.greaterThanEqual(0))
  const albedo=select(crown,vec3(.05,.075,.028),select(paint.w.lessThan(0),vec3(.17,.165,.155),paint.rgb.mul(.8))).toVar()
  const sun=max(0,dot(n,tones.sunDir)).toVar(),plain=float(0).toVar(),sunny=float(0).toVar(),walled=select(wall,.62,0).toVar()
  for(const [x,y] of SPOTS){
    const at=q.add(a.mul(x)).add(b.mul(y)).toVar()
    const bay=vec2(at.x.mul(n.z).sub(at.z.mul(n.x)).div(2.9),at.y.div(3.3)),edge=abs(fract(bay).sub(.5)).toVar()
    const shade=smoothstep(.17,.25,edge.x).oneMinus().mul(smoothstep(.24,.32,edge.y).oneMinus()).mul(walled).oneMinus().toVar()
    plain.addAssign(shade)
    If(sun.greaterThan(0),()=>{sunny.addAssign(shade.mul(sunReaches(at.add(n.mul(.15)))))})
  }
  return albedo.mul(streetlight(q,n).mul(plain).add(sunbeam.mul(sun).mul(sunny))).div(SPOTS.length)
}
/** What the ray `r` from `p` meets among the triangles of the city: its light, and the metres to it, below zero for a crown. The light of a passing vehicle
 * is whole, so its metres are 0. Past the last triangles there is the sky, `LONGEST` metres off. The rays `r1` from `p1` and `r2` from `p2` are those of the next
 * texels across and down. A way of no length says that there is none. */
export const streetMet=Fn(([p,r,p1,r1,p2,r2]:[V3,V3,V3,V3,V3,V3])=>{
  const out=vec4(0).toVar(),{strike,shapeAt}=cityTree(),{metres,found}=strike(p,r,float(LONGEST),float(.5)),passer=passerOn(p,r,metres).toVar()
  If(passer.y.greaterThan(-.5),()=>{
    const q=p.add(r.mul(passer.x)).toVar(),{paint,normal,rail}=sideOf(passer.y,q),light=paint.rgb.mul(falling(q,normal)).toVar()
    const pane=skyAt(tones,normal.add(vec3(0,.3,0)).normalize()).mul(.16).add(vec3(.9,.72,.48).mul(indoors).mul(select(rail,1,0)))
    out.assign(vec4(mix(light,pane,paint.w),0))
  }).ElseIf(found.greaterThanEqual(0),()=>{
    const {normal,paint}=shapeAt(found,r),q=p.add(r.mul(metres)).toVar()
    out.assign(vec4(ownLook(q,normal,paint,besideOn(q,normal,p1,r1).toVar(),besideOn(q,normal,p2,r2).toVar()),metres.max(.1).mul(select(paint.w.lessThan(LEAF+.5),-1,1))))
  }).Else(()=>{out.assign(vec4(above.sky?skySeen(above.sky,r):skyAt(tones,r),LONGEST))})
  return out
})
