import {Vector4} from 'three'
import type {Node} from 'three/webgpu'
import {If,Loop,abs,clamp,cos,dot,exp,float,max,min,mix,normalize,pow,renderGroup,sin,smoothstep,sqrt,uniformArray,vec2,vec4} from 'three/tsl'
import {number} from './gpu/nodes.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V4=Node<'vec4'>
/** So many boats draw their waves at a time, the nearest ones. */
export const WAKES=4
/** Metres behind a boat where the last of its waves is gone. */
export const TRAIL=420
const GRAVITY=9.81
const list=(values:Vector4[])=>uniformArray(values,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):V4}
const places=Array.from({length:WAKES},()=>new Vector4()),shapes=Array.from({length:WAKES},()=>new Vector4())
const where=list(places),what=list(shapes)

/** Boats under way write themselves here in every frame: the place and the way they go, then their length, beam, speed and how much their course bends,
 * in turns of one radian a metre. A speed of 0 leaves a place empty. */
export const wakes={live:number(),places,shapes}

/** What boats do to the water at `p`: slope to the east and south, height, and foam. `still` is how much the wash has smoothed the small ripples.
 * The waves behind a boat stand still in its own eyes. At each place two of them cross, one that follows the boat and one that runs out to the side, and
 * beyond a third of the way out there is none. `pixel` is how many metres a point of the picture sees, and no wave shorter than two of them is drawn. */
export function wakeAt(p:V2,pixel:F){
  const sum=vec4(0).toVar(),still=float(0).toVar()
  If(wakes.live.greaterThan(0),()=>{
    Loop(WAKES,({i})=>{
      const at=where.element(i).toVar(),{x:length,y:beam,z:speed,w:bend}=what.element(i).toVar(),off=p.sub(at.xy).toVar()
      // Metres behind the bow, and to the right of the course that it took.
      const back=length.mul(.5).sub(dot(off,at.zw)).toVar(),side=dot(off,vec2(at.w.negate(),at.z)).sub(back.mul(back).mul(bend).mul(.5)).toVar(),out=abs(side).toVar()
      If(speed.greaterThan(0).and(back.greaterThan(-2)).and(back.lessThan(TRAIL)).and(out.lessThan(back.mul(.45).add(beam.mul(2)))),()=>{
        const far=max(back,.8).toVar(),t=clamp(out.div(far),.012,.3535).toVar(),root=sqrt(max(t.mul(t).mul(-8).add(1),0)).toVar()
        const age=smoothstep(TRAIL*.35,TRAIL,far).oneMinus().toVar(),within=smoothstep(.34,.43,out.div(far)).oneMinus().mul(smoothstep(0,2,back)).toVar()
        // The way it went when it was here.
        const ahead=normalize(at.zw.sub(vec2(at.w.negate(),at.z).mul(back.mul(bend)))).toVar()
        const first=float(GRAVITY).div(speed.mul(speed)).toVar(),high=beam.mul(speed).mul(.0085).mul(pow(far.div(length).add(.6),-.42)).mul(age).mul(within).toVar()
        for(const [sign,share] of [[-1,.55],[1,1]] as const){
          // The angle at which the wave that is seen here left the boat.
          const lean=root.mul(sign).add(1).div(t.mul(4)).toVar(),wide=lean.mul(lean).add(1).toVar(),k=first.mul(wide).toVar(),across=float(1).div(sqrt(wide)).toVar()
          const phase=lean.mul(t).sub(1).mul(far).mul(across).mul(k).toVar()
          const a=high.mul(share).mul(smoothstep(.7,2.2,k.mul(pixel)).oneMinus()).mul(smoothstep(8,25,k.mul(beam)).oneMinus()).mul(min(float(1).div(k.mul(high).mul(2.2).add(1e-4)),1)).toVar()
          const slope=cos(phase).mul(a).mul(k).toVar(),outward=lean.mul(across).mul(side.sign())
          sum.addAssign(vec4(ahead.mul(across).add(vec2(ahead.y.negate(),ahead.x).mul(outward)).mul(slope),sin(phase).mul(a),0))
        }
        // Water that the hull and the screw have stirred lies flat and pale behind the boat, with foam in it that soon goes. More of it breaks off both bows.
        const astern=back.sub(length.mul(.9)).toVar(),half=beam.mul(.36).add(max(astern,0).pow(.6).mul(.16)).toVar()
        const strip=smoothstep(half.mul(1.15),half.mul(.55),out).mul(smoothstep(-1,1,astern)).toVar()
        const curl=smoothstep(beam.mul(.17).add(.16),0,abs(out.sub(min(back.mul(.62),beam.mul(.5).add(back.mul(.13)))))).mul(exp(back.div(length).mul(-1.5))).mul(smoothstep(-.6,.6,back))
        const lively=smoothstep(1.2,4.5,speed)
        sum.w.assign(max(sum.w,max(strip.mul(exp(max(astern,0).div(speed.mul(5.5)).negate())),curl.mul(.9)).mul(mix(.55,1,lively))))
        still.assign(max(still,strip.mul(age).mul(.75)))
      })
    })
  })
  return {slope:sum.xy as V2,height:sum.z as F,foam:sum.w as F,still:still as F}
}
export type Wake=ReturnType<typeof wakeAt>
