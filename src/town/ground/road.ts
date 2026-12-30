import type {Node} from 'three/webgpu'
import {Break,If,Loop,abs,cos,dot,float,floor,fract,int,ivec2,length,max,min,mix,mod,select,sin,smoothstep,vec2,vec3,vec4} from 'three/tsl'
import {MARK_CELL,MARK_SIDE,MARK_TEXELS,rutCentre,rutSide,wheelMarks} from '../../render/ruts.js'
import {CRACK,LID,OIL,PATCH} from './repairs.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>

/** Bytes of the list below the wheel tracks. */
const row=(n:F)=>floor((wheelMarks.load(ivec2(int(mod(n,rutSide)),int(floor(n.div(rutSide)).add(rutSide)))) as unknown as V4).mul(255).add(.5))
const two=(low:F,high:F)=>low.add(high.mul(256))
/** The colour of cast iron, rusty in the hollows and rubbed bright by tyres. */
const IRON=vec3(.118,.108,.1)
/** The slots of a grate end before its frame, in metres from the middle. */
const FRAME=.19

/** What people repaired in the asphalt, from `packMarks`. Every edge is as sharp as the pixel is small, and fades before it could flicker:
 * `x` and `y` say how far the place moves from one pixel to the next. `rough` is noise some centimetres wide. */
export function repaired({p,x,y,reach,rough}:{p:V2;x:V2;y:V2;reach:F;rough:F}){
  const tone=float(1).toVar(),tar=float(0).toVar(),smooth=float(0).toVar(),iron=float(0).toVar(),metal=vec3(0).toVar(),lean=vec2(0).toVar()
  const cell=floor(p.sub(rutCentre).div(MARK_CELL).add(MARK_SIDE/2)).toVar()
  If(reach.lessThan(112).and(min(cell.x,cell.y).greaterThanEqual(0)).and(max(cell.x,cell.y).lessThan(MARK_SIDE)),()=>{
    const list=row(cell.y.mul(MARK_SIDE).add(cell.x)).toVar(),near=smoothstep(82,112,reach).oneMinus().toVar()
    Loop(3,({i}:{i:Node<'int'>})=>{
      const n=float(i),id=select(n.equal(0),list.x,select(n.equal(1),list.y,list.z)).add(mod(floor(list.w.div(n.mul(2).exp2())),4).mul(256)).toVar()
      If(id.lessThan(.5),()=>{Break()})
      const first=id.sub(1).mul(MARK_TEXELS).add(MARK_SIDE*MARK_SIDE).toVar(),place=row(first).toVar(),shape=row(first.add(1)).toVar(),kind=row(first.add(2)).toVar()
      const seed=row(first.add(3)).x.div(255).toVar()
      const turn=two(shape.x,shape.y).mul(Math.PI*2/65535).toVar(),t=vec2(cos(turn),sin(turn)).toVar(),side=vec2(t.y.negate(),t.x)
      const half=vec2(two(shape.z,shape.w),two(kind.x,kind.y)).div(1000).toVar()
      const from=p.sub(rutCentre).sub(vec2(two(place.x,place.y),two(place.z,place.w)).div(256).sub(MARK_CELL*MARK_SIDE/2)).toVar()
      const at=vec2(dot(from,t),dot(from,side)).toVar()
      /** How far the place moves in a pixel, along the mark and across it. */
      const foot=max(vec2(abs(dot(x,t)).add(abs(dot(y,t))),abs(dot(x,side)).add(abs(dot(y,side)))),vec2(.002)).toVar()
      /** The share of the pixel that lies within a box. */
      const within=(half:V2,at:V2,foot:V2)=>{
        const part=half.sub(abs(at)).div(foot).add(.5).clamp(vec2(0),min(half.mul(2).div(foot),vec2(1)))
        return part.x.mul(part.y)
      }
      If(kind.z.equal(PATCH),()=>{
        const inside=within(half,at,foot).mul(near).toVar(),own=kind.w.div(128).toVar()
        // Bitumen closes the cut. Tyres pull it off in places.
        const wide=mix(.014,.045,seed.mul(seed)),seam=within(half.add(wide),at,foot).sub(within(half.sub(wide),at,foot)).mul(near).mul(smoothstep(.2,.42,rough.add(seed.mul(.3))))
        // The roller leaves the edge a little proud, and the middle settles.
        const edge=half.sub(abs(at)),slope=vec2(smoothstep(.02,.16,edge.x),smoothstep(.02,.16,edge.y)).oneMinus().mul(at.sign()).mul(inside).mul(.035)
        lean.addAssign(t.mul(slope.x).add(side.mul(slope.y)))
        tone.assign(mix(tone,own,inside))
        smooth.assign(mix(smooth,own.oneMinus().mul(2).clamp(0,1),inside))
        tar.assign(mix(tar,0,inside))
        tar.assign(max(tar,seam))
      }).ElseIf(kind.z.equal(OIL),()=>{
        // It has no edge. Many small drops have run into one dark strip.
        const soft=smoothstep(.1,1,abs(at.y).div(half.y)).oneMinus().mul(smoothstep(.3,1,abs(at.x).div(half.x)).oneMinus()).mul(near)
        tone.mulAssign(soft.mul(smoothstep(.15,.65,rough)).mul(kind.w.div(-256)).add(1))
        tar.assign(max(tar,soft.mul(.25)))
      }).ElseIf(kind.z.lessThanEqual(CRACK),()=>{
        const open=kind.z.equal(CRACK),phase=seed.mul(40)
        const bent=sin(at.x.mul(1.13).add(phase)).mul(.11).add(sin(at.x.mul(3.1).add(phase.mul(2.3))).mul(.05)).add(sin(at.x.mul(8.7).add(phase.mul(4.1))).mul(.018))
        const ends=smoothstep(0,.9,half.x.sub(abs(at.x)))
        const width=half.y.mul(sin(at.x.mul(2.3).add(phase)).mul(.3).add(1)).mul(select(open,.22,1)).mul(ends.mul(.6).add(.4))
        // Along the line of sight a pixel is long, and the crack bends within it.
        const band=within(vec2(half.x,width),at.sub(vec2(0,bent)),vec2(foot.x,foot.y.add(min(foot.x,.6).mul(.16)))).mul(near).mul(smoothstep(.12,.3,rough.add(seed.mul(.35))))
        tar.assign(max(tar,select(open,0,band)))
        tone.mulAssign(select(open,band.mul(-.62),0).add(1))
      }).Else(()=>{
        const round=kind.z.equal(LID),far=length(at).max(.01).toVar(),blur=dot(foot,abs(at)).div(far).max(.002).toVar(),fine=max(foot.x,foot.y)
        const disc=(radius:number)=>float(radius).sub(far).div(blur).add(.5).clamp(0,1).mul(min(1,float(radius*2).div(fine)))
        const plate=select(round,disc(.29),within(half,at,foot)).mul(near).toVar()
        // Bitumen and wet dirt lie around the frame.
        const ring=select(round,disc(.41),within(half.add(.1),at,foot)).mul(near).sub(plate).max(0)
        tone.mulAssign(ring.mul(-.42).mul(rough.mul(.8).add(.6)).add(1))
        tar.assign(max(mix(tar,0,plate),ring.mul(.4)))
        // The pattern of a lid, and the slots of a grate. Further off they are one grey.
        const clear=smoothstep(.012,.04,fine).oneMinus()
        const stud=abs(fract(at.div(.062)).sub(.5)),knobs=smoothstep(.2,.32,max(stud.x,stud.y)).mul(select(far.lessThan(.235),1,0))
        const slot=smoothstep(.24,.3,abs(fract(at.x.div(.062)).sub(.5))).oneMinus().mul(select(max(abs(at.x),abs(at.y)).lessThan(FRAME),1,0))
        const relief=select(round,mix(.12,knobs.mul(-.45).add(smoothstep(.24,.25,far).mul(smoothstep(.262,.268,far).oneMinus()).mul(-.6)).add(.16),clear),mix(-.42,slot.mul(-.94).add(.1),clear))
        metal.assign(mix(metal,IRON.mul(relief.add(1)).mul(rough.mul(.5).add(.75)),plate))
        iron.assign(max(iron,plate))
      })
    })
  })
  return {tone,tar,smooth,iron,metal,lean}
}
