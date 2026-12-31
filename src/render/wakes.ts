import {Vector4} from 'three'
import type {Node} from 'three/webgpu'
import {If,Loop,abs,clamp,cos,dot,exp,float,length,max,min,mix,normalize,pow,renderGroup,sin,smoothstep,sqrt,uniformArray,vec2,vec4} from 'three/tsl'
import {number} from './gpu/nodes.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V4=Node<'vec4'>
/** So many boats draw their waves at a time, the nearest ones. */
export const WAKES=4
/** Metres behind a boat where the last of its waves is gone. */
const TRAIL=420
/** Points of the course behind each boat, and the seconds from one to the next. */
export const POINTS=10,APART=10
const GRAVITY=9.81
const list=(values:Vector4[])=>uniformArray(values,'vec4').setGroup(renderGroup) as unknown as {element(i:Node):V4}
const some=(count:number)=>Array.from({length:count},()=>new Vector4())
const hulls=some(WAKES),areas=some(WAKES),course=some(WAKES*POINTS),what=list(hulls),around=list(areas),went=list(course)

/** Boats under way write themselves here in every frame. `hulls` holds length, beam and speed, `areas` the middle and the radius of a circle around the
 * whole wake, and `course` where each boat was and the way it went, now and at `POINTS` moments before. A speed of 0 leaves a place empty. */
export const wakes={live:number(),hulls,areas,course}
/** Fits the circle of boat `i` around its course. */
export function surround(i:number){
  const all=course.slice(i*POINTS,(i+1)*POINTS),mean=(k:'x'|'y')=>all.reduce((sum,p)=>sum+p[k],0)/POINTS,x=mean('x'),z=mean('y')
  let along=0
  const reach=all.map((p,j)=>{
    if(j)along+=Math.hypot(p.x-all[j-1].x,p.y-all[j-1].y)
    return Math.hypot(p.x-x,p.y-z)+along*.45+2*hulls[i].y
  })
  areas[i].set(x,z,Math.max(...reach)+hulls[i].x,0)
}

/** What boats do to the water at `p`: slope to the east and south, height, and foam. `still` is how much the wash has smoothed the small ripples.
 * The waves behind a boat stand still in its own eyes. At each place two of them cross, one that follows the boat and one that runs out to the side, and
 * beyond a third of the way out there is none. `pixel` is how many metres a point of the picture sees, and no wave shorter than two of them is drawn. */
export function wakeAt(p:V2,pixel:F){
  const sum=vec4(0).toVar(),still=float(0).toVar()
  If(wakes.live.greaterThan(0),()=>{
    Loop(WAKES,({i})=>{
      const hull=what.element(i).toVar(),circle=around.element(i).toVar(),speed=hull.z
      If(speed.greaterThan(0).and(length(p.sub(circle.xy)).lessThan(circle.z)),()=>{
        const size=hull.x,beam=hull.y,bow=size.mul(.5)
        // The place on the course that this water lies abeam of. Between two points it follows from how far the water is past the line across the boat at
        // each of them. Neighbours share that line, so no wave has a kink where they meet.
        const best=float(1e6).toVar(),back=float(-99).toVar(),side=float(0).toVar(),ahead=vec2(1,0).toVar(),gone=float(0).toVar()
        const one=went.element(i.mul(POINTS)).toVar(),past=dot(p.sub(one.xy),one.zw).negate().toVar()
        Loop({start:1,end:POINTS,name:'k'} as never,(({k}:{k:Node<'int'>})=>{
          const two=went.element(i.mul(POINTS).add(k)).toVar(),long=max(length(two.xy.sub(one.xy)),.01).toVar(),left=dot(p.sub(two.xy),two.zw).toVar()
          // The course runs straight on in front of the boat and behind the last point.
          const inside=past.greaterThanEqual(0).or(k.equal(1)).and(left.greaterThanEqual(0).or(k.equal(POINTS-1)))
          If(inside,()=>{
            const t=past.max(0).div(max(past.max(0).add(left.max(0)),1e-3)).toVar(),u=t.oneMinus().toVar(),over=min(past,0).sub(min(left,0)).toVar()
            const way=normalize(one.zw.mul(u).add(two.zw.mul(t))).toVar()
            const at=one.xy.mul(u.mul(u).mul(t.mul(2).add(1))).add(two.xy.mul(t.mul(t).mul(u.mul(2).add(1)))).add(two.zw.mul(t).sub(one.zw.mul(u)).mul(t.mul(u).mul(long))).sub(way.mul(over)).toVar()
            const across=dot(p.sub(at),vec2(way.y.negate(),way.x)).toVar()
            If(across.abs().lessThan(best),()=>{
              best.assign(across.abs())
              back.assign(gone.add(t.mul(long)).add(over))
              side.assign(across)
              ahead.assign(way)
            })
          })
          gone.addAssign(long)
          past.assign(left.negate())
          one.assign(two)
        }) as never)
        // From here on metres behind the bow.
        back.addAssign(bow)
        const out=abs(side).toVar()
        If(back.greaterThan(-2).and(out.lessThan(back.mul(.45).add(beam.mul(2)))),()=>{
          const far=max(back,.8).toVar(),t=clamp(out.div(far),.012,.3535).toVar(),root=sqrt(max(t.mul(t).mul(-8).add(1),0)).toVar()
          const end=min(gone.mul(1.25),TRAIL),age=smoothstep(end.mul(.35),end,far).oneMinus().toVar(),within=smoothstep(.34,.43,out.div(far)).oneMinus().mul(smoothstep(0,2,back)).toVar()
          const first=float(GRAVITY).div(speed.mul(speed)).toVar(),high=beam.mul(speed).mul(.0085).mul(pow(far.div(size).add(.6),-.42)).mul(age).mul(within).toVar()
          for(const [sign,share] of [[-1,.55],[1,1]] as const){
            // The angle at which the wave that is seen here left the boat.
            const lean=root.mul(sign).add(1).div(t.mul(4)).toVar(),wide=lean.mul(lean).add(1).toVar(),k=first.mul(wide).toVar(),across=float(1).div(sqrt(wide)).toVar()
            const phase=lean.mul(t).sub(1).mul(far).mul(across).mul(k).toVar()
            const a=high.mul(share).mul(smoothstep(.7,2.2,k.mul(pixel)).oneMinus()).mul(smoothstep(8,25,k.mul(beam)).oneMinus()).mul(min(float(1).div(k.mul(high).mul(2.2).add(1e-4)),1)).toVar()
            const slope=cos(phase).mul(a).mul(k).toVar(),outward=lean.mul(across).mul(side.sign())
            sum.addAssign(vec4(ahead.mul(across).add(vec2(ahead.y.negate(),ahead.x).mul(outward)).mul(slope),sin(phase).mul(a),0))
          }
          // Water that the hull and the screw have stirred lies flat and pale behind the boat, with foam in it that soon goes. More of it breaks off both bows.
          const astern=back.sub(size.mul(.9)).toVar(),half=beam.mul(.3).add(max(astern,0).pow(.6).mul(.16)).toVar()
          const strip=smoothstep(half.mul(.15),half.mul(1.45),out).oneMinus().mul(smoothstep(-1,1,astern)).toVar()
          const curl=smoothstep(0,beam.mul(.17).add(.16),abs(out.sub(min(back.mul(.62),beam.mul(.5).add(back.mul(.13)))))).oneMinus().mul(exp(back.div(size).mul(-1.5))).mul(smoothstep(-.6,.6,back))
          const lively=smoothstep(1.2,4.5,speed)
          sum.w.assign(max(sum.w,max(strip.mul(exp(max(astern,0).div(speed.mul(4.5)).negate())).mul(.92),curl.mul(.9)).mul(mix(.55,1,lively))))
          still.assign(max(still,strip.mul(age).mul(.75)))
        })
      })
    })
  })
  return {slope:sum.xy as V2,height:sum.z as F,foam:sum.w as F,still:still as F}
}
