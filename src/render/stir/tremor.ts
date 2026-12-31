import type {Node} from 'three/webgpu'
import {If,abs,cos,dot,exp,float,floor,fract,length,max,mix,sin,smoothstep,vec2} from 'three/tsl'
import {four,number} from '../gpu/nodes.js'
import type {Passer} from './air.js'

type F=Node<'float'>
type V2=Node<'vec2'>
/** Forty tonnes on steel shake the ground, and the ground tells before the ear does. The shader of the street has no room for another picture, so
 * the two heaviest bodies near the eye travel as plain numbers: place and way, then half length and strength. */
const spots=[four(0,0,1,0),four(0,0,1,0)],forms=[four(),four()],shaken=number()
/** Metres beside the rails after which a third is left. Along them it runs further. */
const REACH=6,ALONG=.42

/** How much the ground trembles at a place, from 0 to 1. */
export function tremor(p:V2){
  const all=float(0).toVar()
  for(const [i,spot] of spots.entries()){
    const off=p.sub(spot.xy),along=max(abs(dot(off,spot.zw)).sub(forms[i].x),0),side=max(abs(off.x.mul(spot.w).sub(off.y.mul(spot.z))).sub(1.2),0)
    all.assign(max(all,forms[i].y.mul(exp(length(vec2(along.mul(ALONG),side)).div(-REACH)))))
  }
  return all
}
/** How the surface of standing water leans while the ground shakes: fine waves that run away from the rails, and rings that open at random places. */
export function shivers(p:V2,t:F,pool:F,footprint:F,grain:(uv:V2)=>Node<'vec4'>){
  const out=vec2(0).toVar()
  If(shaken.greaterThan(0).and(pool.greaterThan(.01)).and(footprint.lessThan(.14)),()=>{
    // Seen flat from afar only the long waves are left.
    const hard=tremor(p).mul(pool).mul(smoothstep(.06,.14,footprint).oneMinus()).toVar(),close=smoothstep(.02,.06,footprint).oneMinus().toVar()
    If(hard.greaterThan(.012),()=>{
      const spot=spots[0],way=vec2(spot.w.negate(),spot.z),side=dot(p.sub(spot.xy),way).toVar(),bent=grain(p.mul(1.3)).xy.sub(.5).toVar()
      const from=way.mul(side.sign()),far=abs(side).add(bent.x.mul(.5)),run=dot(p,spot.zw).add(bent.y.mul(.6))
      out.addAssign(from.mul(cos(far.mul(38).sub(t.mul(17)))).add(from.mul(cos(far.mul(67).sub(t.mul(29)).add(run.mul(5)))).mul(.6)).mul(.065))
      out.addAssign(spot.zw.mul(cos(run.mul(44).add(bent.x.mul(9))).mul(sin(t.mul(19)))).mul(.03))
      for(const [scale,rate,shift] of [[1.1,.8,3.3],[1.9,1.1,41.7]] as const){
        const q=p.mul(scale).add(shift).toVar(),cell=floor(q).toVar(),own=grain(cell.add(.5)).toVar(),clock=t.mul(rate).add(own.z.mul(7)).toVar(),turn=floor(clock),age=fract(clock).toVar()
        const pick=fract(own.xy.mul(3.7).add(turn.mul(vec2(.618,.414)))).mul(.4).add(.3),off=q.sub(cell).sub(pick).toVar(),d=length(off).toVar(),edge=d.sub(age.mul(.46)).toVar()
        out.addAssign(off.div(max(d,.02)).mul(sin(edge.mul(mix(40,26,age)))).mul(exp(edge.mul(edge).mul(-110))).mul(age.oneMinus()).mul(smoothstep(.5,.4,d)).mul(.4))
      }
      out.mulAssign(close)
      out.addAssign(from.mul(cos(far.mul(13).sub(t.mul(7)).add(bent.y.mul(3)))).add(spot.zw.mul(cos(run.mul(9).add(t.mul(5)).add(bent.x.mul(5))))).mul(.06))
      out.mulAssign(hard)
    })
  })
  return out
}
const force=({bulk,speed}:Passer)=>bulk*bulk*Math.min(1,speed/5)
/** The same as `tremor`, for whoever asks outside a shader. */
export function shakenAt({x,z}:{x:number;z:number},passers:Iterable<Passer>){
  let all=0
  for(const b of passers){
    const dx=x-b.x,dz=z-b.z,along=Math.max(0,Math.abs(dx*b.tx+dz*b.tz)-b.half),side=Math.max(0,Math.abs(dx*b.tz-dz*b.tx)-1.2)
    all=Math.max(all,force(b)*Math.exp(-Math.hypot(along*ALONG,side)/REACH))
  }
  return all
}
/** Once a picture: what shakes the ground around the eye. */
export function shakes(passers:readonly Passer[],eye:{x:number;z:number}){
  const reach=(b:Passer)=>Math.max(0,Math.hypot(b.x-eye.x,b.z-eye.z)-b.half)
  const near=passers.filter(b=>force(b)>.03&&reach(b)<60).sort((a,b)=>reach(a)-reach(b)-20*(force(a)-force(b)))
  shaken.value=near.length
  for(let i=0;i<2;i++){
    const b=near[i]
    if(b)spots[i].value.set(b.x,b.z,b.tx,b.tz)
    forms[i].value.set(b?.half??0,b?force(b):0,0,0)
  }
}
