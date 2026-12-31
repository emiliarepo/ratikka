import type {Node} from 'three/webgpu'
import {Fn,If,abs,dot,float,fract,length,max,mix,select,smoothstep,vec2,vec3,vec4} from 'three/tsl'
import {colour,number} from '../gpu/nodes.js'
import {lightFrom} from '../gpu/surroundings.js'
import {LEAF} from '../optics/lumps.js'
import {cityTree} from '../optics/rays.js'
import {around,aroundEye,curvedAt,smooth,spread,viewOf} from './around.js'
import {passerOn,sideOf} from './passers.js'
import {skyAt,skySeen,sunReaches,tones} from './shaders.js'
import type {SkyUniforms} from '../weather.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** 1 while the triangles of the city are on the graphics card, and the light of the sun on a wall that faces it. */
export const planted=number(),sunbeam=colour(),indoors=number()
/** The sky of the stage, whose picture has the clouds of the moment. */
export const above:{sky?:SkyUniforms}={}
/** Metres that a mirrored ray goes among the triangles, and how far, in metres, what a view shows may stand from them. Crowns are only lumps there. */
const LONGEST=150,ALIKE=.6,CROWN=5,PASSER=.35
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
/** The street along `r` as it truly stands: a ray finds the place among the triangles of the city, and the views show what it looks like. Alpha is 0
 * where nobody knows. With `calm` at 1 a vehicle on the way is a plain painted box: a view agrees with only half of it, and the edge between the two
 * would tear on a curved coat. */
export const streetMet=Fn(([p,r,wide,calm]:[V3,V3,F,F])=>{
  const map=around,out=vec4(0).toVar()
  /** What the views show of the place `q`, if one holds it to within `near` metres, or else its `own` look. */
  const shown=(q:V3,near:F,own:()=>V3)=>{
    const far=length(q.sub(aroundEye)).toVar(),view=viewOf(q).toVar(),loose=near.add(far.mul(.01)).toVar()
    const off=abs(far.sub(far.div(view.z.mul(smooth(map,view.xy).a).max(1e-4)))),seen=smoothstep(loose,loose.mul(2),off).oneMinus().toVar(),light=vec3(0).toVar()
    If(seen.lessThan(1),()=>{light.assign(own())})
    If(seen.greaterThan(0),()=>{light.assign(mix(light,curvedAt(map,q,spread(q,p,wide).max(1.4)),seen))})
    return light
  }
  If(planted.greaterThan(.5),()=>{
    const {strike,shapeAt}=cityTree(),{metres,found}=strike(p,r,float(LONGEST),float(.5)),passer=passerOn(p,r,metres).toVar()
    If(passer.y.greaterThan(-.5),()=>{
      // A view is some pictures old, and a tram has driven on since. Where it has, its side is painted here.
      const q=p.add(r.mul(passer.x)).toVar(),{paint,normal,rail}=sideOf(passer.y,q),light=paint.rgb.mul(falling(q,normal)).toVar()
      const pane=skyAt(tones,normal.add(vec3(0,.3,0)).normalize()).mul(.16).add(vec3(.9,.72,.48).mul(indoors).mul(select(rail,1,0)))
      const look=()=>mix(light,pane,paint.w)
      If(calm.greaterThan(.5),()=>{out.assign(vec4(look(),1))}).Else(()=>{out.assign(vec4(shown(q,float(PASSER),look),1))})
    }).ElseIf(found.greaterThanEqual(0),()=>{
      const q=p.add(r.mul(metres)).toVar(),{normal,paint}=shapeAt(found,r)
      out.assign(vec4(shown(q,select(paint.w.lessThan(LEAF+.5),CROWN,ALIKE),()=>ownLook(q,normal,paint)),1))
    }).Else(()=>{
      // Past the last triangles stand houses that the views show, and above them the sky.
      const q=p.add(r.mul(LONGEST)).toVar(),view=viewOf(q),far=smooth(map,view.xy).a.toVar(),open=smoothstep(1/LONGEST*.8,1/LONGEST*1.4,far).toVar()
      out.assign(vec4(mix(curvedAt(map,q,spread(q,p,wide).max(1.4)),above.sky?skySeen(above.sky,r):skyAt(tones,r),max(open,smoothstep(.2,.3,r.y))),1))
    })
  })
  return out
})
