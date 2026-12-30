import {Fn,If,abs,float,floor,fract,length,max,min,mix,mod,smoothstep,step,vec2} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {initialLevel} from '../../render/levels.js'
import {grain,speck} from '../../render/gpu/grain.js'

type F=Node<'float'>
type V2=Node<'vec2'>

/** How the cover of a seat is made. Each kind of vehicle has its own. */
export const HIDE=0,DASHES=1,TWILL=2,CHECKS=3,CORD=4
export type Weave=typeof HIDE|typeof DASHES|typeof TWILL|typeof CHECKS|typeof CORD

const one=float(1),THREAD=.0026
const line=(at:F,half:number,soft:F)=>one.sub(smoothstep(float(half).sub(soft),float(half).add(soft),abs(at)))

/** The shade of a cover around 1. `at` is in metres, across the seat and along the cloth. Its threads are gone
 * before they could shimmer, then the pattern, and what is left are the places where people sat. `pixel` is the
 * size of a pixel on it. */
export const cover=(at:V2,weave:F,pixel:F)=>Fn(()=>{
  const soft=pixel.mul(.6).toVar()
  const worn=grain(at.mul(vec2(11,7.3))).sub(.5).mul(.2).add(grain(at.mul(vec2(37,29))).sub(.5).mul(.08))
  const tone=worn.add(1).toVar(),shown=one.sub(smoothstep(.0035,.0125,pixel)).toVar()
  If(shown.greaterThan(0),()=>{
    const pattern=float(0).toVar()
    If(weave.lessThan(DASHES+.5),()=>{
      const row=floor(at.y.div(.0104)).toVar(),along=fract(at.x.div(.021).add(mod(row,2).mul(.5))).sub(.5).mul(.021)
      const across=fract(at.y.div(.0104)).sub(.5).mul(.0104)
      pattern.assign(line(along,.0056,soft).mul(line(across,.0021,soft)).mul(.46).sub(.1))
    }).ElseIf(weave.lessThan(TWILL+.5),()=>{
      const slant=at.x.add(at.y.mul(.62)).toVar(),strand=floor(slant.div(.0086)).toVar()
      const gap=step(.24,fract(at.y.div(.034).add(speck(vec2(strand,5)))))
      pattern.assign(line(fract(slant.div(.0086)).sub(.5).mul(.0086),.0017,soft).mul(gap).mul(.46).sub(.12))
    }).ElseIf(weave.lessThan(CHECKS+.5),()=>{
      const cell=at.div(.0185).toVar(),inner=abs(fract(cell).sub(.5)).mul(.0185).toVar()
      const square=mod(floor(cell.x).add(floor(cell.y)),2)
      const thin=max(line(inner.x.sub(.0092),.0011,soft),line(inner.y.sub(.0092),.0011,soft))
      pattern.assign(square.mul(.2).sub(.1).add(thin.mul(.42)).sub(.05))
    }).Else(()=>{
      const rib=abs(fract(at.x.div(.0068)).sub(.5)).mul(2)
      pattern.assign(rib.mul(rib).mul(-.68).add(.2))
    })
    tone.addAssign(pattern.mul(shown))
    if(!initialLevel.compact){
      const near=one.sub(smoothstep(.0012,.003,pixel)).toVar()
      If(near.greaterThan(0),()=>{
        const t=at.div(THREAD).toVar(),cell=floor(t).toVar(),over=mod(cell.x.add(cell.y),2).toVar(),f=abs(fract(t).sub(.5)).mul(2).toVar()
        const round=mix(f.x,f.y,over),yarn=speck(mix(vec2(cell.x,3),vec2(cell.y,47),over)).sub(.5).mul(.24)
        tone.mulAssign(round.mul(round).mul(-.6).add(1.2).add(yarn).sub(1).mul(near).add(1))
      })
    }
  })
  return max(tone,.2)
})()

/** The cord sewn into the edge of a cover, with the shade beside it and the seam that holds it. `edge` is the way to the edge. */
export const piping=(edge:F,along:F,pixel:F)=>Fn(()=>{
  const soft=pixel.mul(.6).toVar(),off=abs(edge.sub(.016)).toVar()
  const cord=line(off,.0042,soft).toVar(),shown=one.sub(smoothstep(.0025,.009,pixel)).toVar()
  const shade=one.sub(smoothstep(.0035,.0125,off)).mul(one.sub(cord)).mul(.5)
  const stitch=line(edge.sub(.0275),.0008,soft).mul(step(.32,fract(along.div(.0062)))).mul(.3)
  return cord.mul(off.div(.0042).pow2().mul(-.7).add(.46)).sub(shade).add(stitch).mul(shown).add(1)
})()
/** The same for smooth leather cloth, with its fine grain and the creases of use. */
export const leather=(at:V2,pixel:F,creased=.1)=>{
  const near=one.sub(smoothstep(.0009,.0026,pixel)),even=grain(at.mul(760)).sub(.5).mul(.3).mul(near).add(grain(at.mul(vec2(7,5))).sub(.5).mul(.14))
  return creased?even.sub(smoothstep(.035,.0,abs(grain(at.mul(vec2(9,21))).sub(.5))).mul(creased)).add(1):even.add(1)
}
/** A seam `inset` metres from the round edge of a pad, drawn into the leather, with a row of stitches beside it. */
export const stitched=(edge:F,along:F,inset:number,pixel:F)=>Fn(()=>{
  const soft=pixel.mul(.6).toVar(),off=edge.sub(inset).toVar(),shown=one.sub(smoothstep(.002,.0075,pixel)).toVar()
  const fold=line(off,.001,soft).mul(.42).add(one.sub(smoothstep(.001,.015,abs(off))).mul(.15))
  const thread=line(off.sub(.0052),.0008,soft).mul(step(.3,fract(along.div(.0066))))
  return thread.mul(.3).sub(fold).mul(shown).add(1)
})()
/** Leather drawn down by buttons into soft diamonds. */
export const buttoned=(at:V2,pixel:F)=>{
  const across=vec2(at.x.add(at.y),at.x.sub(at.y)).div(.112),from=abs(fract(across).sub(.5)).toVar()
  const fold=one.sub(smoothstep(0,.13,min(from.x,from.y))),button=one.sub(smoothstep(.055,.085,length(from)))
  const swell=smoothstep(0,.5,from.x).mul(smoothstep(0,.5,from.y))
  return leather(at,pixel).mul(swell.mul(.34).add(.88).sub(fold.mul(.34))).add(button.mul(.3))
}

/** Tram lines that run and bend across a grey cover, with a stop here and there. 1 on a line. */
export const routes=(at:V2,pixel:F)=>Fn(()=>{
  const soft=pixel.mul(.6).toVar(),shown=one.sub(smoothstep(.0035,.012,pixel)).toVar(),drawn=float(0).toVar()
  const run=(along:F,across:F,pitch:number,seed:number)=>{
    const row=floor(across.div(pitch)).toVar(),own=speck(vec2(row,seed)).toVar(),u=along.div(.19).add(own.mul(7)).toVar()
    const bend=abs(fract(u).sub(.5)).mul(4).sub(1).clamp(-.45,.45).mul(pitch*.42)
    const off=fract(across.div(pitch)).sub(.5).mul(pitch).sub(bend).toVar(),part=along.div(.083).add(own.mul(11)).toVar()
    const there=step(.42,speck(vec2(floor(part),row.add(seed)))).toVar()
    const stop=length(vec2(fract(part).sub(.5).mul(.083),off))
    return max(line(off,.0009,soft),one.sub(smoothstep(.0028,float(.0028).add(soft),stop)).mul(step(.5,own))).mul(there)
  }
  If(shown.greaterThan(0),()=>{drawn.assign(max(run(at.x,at.y,.058,3),run(at.y,at.x,.071,29)).mul(shown))})
  // From farther away the lines are a warmer grey.
  return max(drawn,one.sub(shown).mul(.07))
})()
