import type {Node,TextureNode} from 'three/webgpu'
import {Fn,If,abs,cameraPosition,distance,dot,float,length,max,mix,screenCoordinate,select,smoothstep,sqrt,step,vec2,vec3,vec4} from 'three/tsl'
import {number,pair} from '../gpu/nodes.js'
import {Mirroring,mirrorWay} from '../gpu/marks.js'
import {aroundEye,curvedAt,smooth,spread,viewOf} from './around.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>

/** Metres to the eye within which mirrors have their rays walked, and metres that such a ray goes among the triangles of the city. */
export const NEARBY=40,LONGEST=150
/** How far, in metres, what a view shows may stand from the triangle that a ray met. Crowns are only lumps there. */
const ALIKE=.6,CROWN=5
/** How soon two rays are too far apart to tell of one mirror: at one over this, in what the cosine between them lacks. */
const APART=60
/** Half the turn of a mirror's rays within one pixel, in radians, from which one ray no longer speaks for that pixel. The texel it would take its answer
 * from lies up to a pixel away, and past this it is too far off for some pixels and not for their neighbours: an edge then breaks into pieces. */
export const ROUND=Math.acos(1-1/APART)/2
/** What the rays met, in the sheet of mirrors below all else: from `row` on the ways that they went, and to the right of those what they
 * found. `size` is that of each picture, and `share` how many of its texels lie in a pixel of the city. */
export const walked={size:pair(1,1),row:number(),share:pair(1,1),live:number(),/** Metres from the eye within which no house is missing among the triangles. */whole:number(LONGEST)}
/** Notes the ray `r` that a surface mirrors along from `p`, for the picture of all such rays. */
export const noteWay=(p:V3,r:V3)=>{
  const far=distance(cameraPosition,p).toVar()
  If(far.lessThan(NEARBY),()=>{mirrorWay.assign(new Mirroring(vec3(r.xy,far.add(1).mul(mix(-1,1,step(0,r.z))))))})
}
/** The ray in such a note, and the metres from the eye to where it starts. Below zero there is none. */
export const wayOf=(note:V3)=>({
  away:vec3(note.xy,sqrt(max(0,float(1).sub(dot(note.xy,note.xy)))).mul(mix(-1,1,step(0,note.z)))),
  far:abs(note.z).sub(1)})

/** What stands along `r` as its ray found it before the city was drawn, spread over `wide` metres for each metre on the way. Alpha is how far that is
 * known. A point of the picture has the answer of a texel beside it that belongs to the same surface. Where two texels met different things it takes
 * the way to one of them, as nothing stands in between, and blends their light. Along a front seen at a slant no two are equally far, and with the light of
 * one alone each texel stood there as a block. */
export const walkedAt=(map:TextureNode)=>Fn(([p,r,wide]:[V3,V3,F])=>{
  const out=vec4(0).toVar(),far=distance(cameraPosition,p).toVar()
  If(walked.live.greaterThan(0).and(far.lessThan(NEARBY)),()=>{
    const at=screenCoordinate.xy.mul(walked.share).sub(.5).toVar(),from=at.floor().toVar(),part=at.sub(from).toVar()
    const texels=[[0,0],[1,0],[0,1],[1,1]].map(([x,y])=>{
      const spot=from.add(vec2(x+.5,y+.5)).clamp(vec2(.5),walked.size.sub(.5)).add(vec2(0,walked.row)).toVar() as V2
      const way=wayOf(smooth(map,spot).rgb.toVar()),near=(x?part.x:part.x.oneMinus()).mul(y?part.y:part.y.oneMinus()).toVar()
      // Both sides of an edge would tell of two mirrors.
      const off=abs(way.far.sub(far)).div(far.mul(.02).add(.12)).add(float(1).sub(dot(way.away,r)).mul(APART)).toVar()
      return {met:smooth(map,spot.add(vec2(walked.size.x,0))).toVar() as V4,near,off}
    })
    const best=vec4(0).toVar(),least=float(1).toVar()
    for(const {met,near,off} of texels){
      const worse=off.add(near.oneMinus().mul(.3)).toVar()
      If(off.lessThan(1).and(worse.lessThan(least.add(.3))),()=>{
        best.assign(met)
        least.assign(worse.sub(.3))
      })
    }
    If(least.lessThan(1),()=>{
      const sum=float(0).toVar(),total=float(0).toVar(),blend=vec4(0).toVar()
      for(const {met,near,off} of texels){
        const own=step(off,1).mul(near.add(1e-3)).toVar(),same=own.mul(step(abs(met.w.sub(best.w)),abs(best.w).mul(.04).add(.1))).toVar()
        sum.addAssign(met.w.mul(same))
        total.addAssign(same)
        blend.addAssign(vec4(met.rgb,1).mul(own))
      }
      const way=sum.div(total.max(1e-4)).toVar(),metres=abs(way).toVar(),light=blend.rgb.div(blend.w.max(1e-4)).toVar()
      // A passing tram has its whole look from the ray, since the views are some pictures old.
      If(metres.greaterThan(.05),()=>{
        const q=p.add(r.mul(metres)).toVar(),away=length(q.sub(aroundEye)).toVar(),view=viewOf(q).toVar(),nearness=smooth(map,view.xy).a.toVar()
        const loose=select(way.lessThan(0),CROWN,ALIKE).add(away.mul(.01)).toVar(),off=abs(away.sub(away.div(view.z.mul(nearness).max(1e-4))))
        // Past the last triangles stand houses that the views show, and above them the sky. A view that shows something nearer there looks at another place.
        // Where houses are still on their way to the triangles, the sky behind them is only a guess, and what the views show there counts.
        const seen=select(metres.greaterThan(LONGEST*.99),smoothstep(walked.whole.reciprocal().mul(.8),walked.whole.reciprocal().mul(1.4),nearness).oneMinus().mul(smoothstep(.2,.3,r.y).oneMinus()),smoothstep(loose,loose.mul(2),off).oneMinus()).toVar()
        If(seen.greaterThan(0),()=>{light.assign(mix(light,curvedAt(map,q,spread(q,p,wide).max(1.4)),seen))})
      })
      out.assign(vec4(light,smoothstep(NEARBY*.85,NEARBY,far).oneMinus()))
    })
  })
  return out
})
