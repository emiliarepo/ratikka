import type {Node} from 'three/webgpu'
import {Break,If,Loop,abs,cameraPosition,cos,distance,dot,float,floor,fract,int,ivec2,length,luminance,max,min,mix,mod,select,sin,smoothstep,vec2,vec3,vec4} from 'three/tsl'
import {ASPHALT,MEAN,METRES,askew,rutAt,scan,scanSlope,scanned,widened} from '../../render/materials.js'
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
function repaired({p,x,y,reach,rough}:{p:V2;x:V2;y:V2;reach:F;rough:F}){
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

export interface Place {
  /** The plain colour of asphalt. */
  base:V3
  /** The place in the world, how far it moves to the next pixel, and its distance from the eye. */
  p:V2;x:V2;y:V2;reach:F
  /** Noise from 0 to 1: 16 cm, 3 m and 20 m wide, and two more fields as wide as the second. */
  speck:F;patina:F;scatter:F;drift:V2
  /** The finest grain, and the foot of the kerb where water and dirt collect. */
  fines:V3;gutter:F
  water:F;snow:F;night:F
}
/** The asphalt of a carriageway on Ultra, for the ground and for the decks of bridges, so that one road goes on over the other. Make it outside
 * every branch and `lay` it where there is asphalt. */
export function carriageway(){
  const albedo=vec3(0).toVar(),lean=vec2(0).toVar(),height=float(.6).toVar(),polish=float(0).toVar(),tar=float(0).toVar(),iron=float(0).toVar()
  function lay({base,p,x,y,reach,speck,patina,scatter,drift,fines,gutter,water,snow,night}:Place){
    const clean=water.oneMinus().toVar(),wide=max(length(x),length(y)),marks=rutAt(p).toVar()
    const lanes=smoothstep(38,51,distance(cameraPosition.xz,p)).oneMinus().mul(smoothstep(.45,1.4,wide).oneMinus()).mul(snow.oneMinus()).toVar()
    const wheel=smoothstep(.05,.6,marks.r).mul(lanes).toVar()
    const {tone,tar:sealed,smooth,iron:plate,metal,lean:edges}=repaired({p,x,y,reach,rough:speck.mul(.6).add(patina.mul(.4))})
    polish.assign(marks.r.mul(lanes))
    tar.assign(sealed)
    iron.assign(plate)
    // The road ages in broad fields, and dust and drops of tar lie on it.
    const age=patina.mul(.55).add(scatter.mul(.45)).sub(.5),grain=fines.b.sub(.5).mul(.55).add(speck.sub(.5).mul(.32))
    const colour=base.mul(scatter.sub(.5).mul(.16).add(patina.sub(.5).mul(.14)).add(1)).toVar()
    // Studs wear the tar off the stones, so the lanes turn pale. Water stands in them, and they turn dark.
    colour.mulAssign(mix(wheel.mul(-.32),wheel.mul(.3).sub(.07),clean).add(1))
    // Light stones stand in the road where the tar is gone. A new patch hides them all.
    const visible=smoothstep(12,37,reach).oneMinus().mul(scanned)
    If(visible.greaterThan(0),()=>{
      const metres=METRES[ASPHALT],layer=float(ASPHALT),at=askew(p).add(drift.sub(.5).mul(.34)).div(metres).toVar(),u=askew(x).div(metres),v=askew(y).div(metres)
      const chips=scan(layer,at,u,v),ground=scan(layer,at,vec2(.036,0),vec2(0,.036))
      const grey=luminance(chips.rgb).sub(luminance(ground.rgb)).mul(3.25).add(MEAN).max(.035).toVar()
      const stones=mix(MEAN,grey,smooth.mul(-.65).add(1)).mul(smoothstep(MEAN*1.2,MEAN*2.1,grey).mul(wheel).mul(smooth.mul(-.7).add(1)).mul(.55).add(1))
      height.assign(mix(.6,chips.w,visible))
      colour.mulAssign(mix(1,stones.div(MEAN),visible))
      const filled=water.mul(snow.oneMinus()).mul(.0375)
      lean.assign(scanSlope(layer,at,widened(u,filled),widened(v,filled)).mul(.75).mul(polish.mul(-.48).add(1)).mul(visible))
    })
    // Trams run in a strip of concrete. It is paler than the road, and brown from brakes and rails right beside them.
    const strip=smoothstep(.16,.35,marks.g).mul(lanes).mul(.85).toVar(),grime=smoothstep(.52,.8,marks.g.add(speck.sub(.5).mul(.12)))
    const concrete=mix(vec3(.168,.156,.138).mul(patina.mul(.3).add(.85)),vec3(.066,.05,.038),grime.mul(patina.mul(.35).add(.55)))
    colour.assign(mix(colour.mul(tone),concrete.mul(mix(1,.6,water)),strip))
    tar.mulAssign(strip.mul(.8).oneMinus())
    // By day the dry road is pale with dust. By night and in rain it is what lies below.
    const dusty=clean.mul(night.oneMinus()),shoulder=gutter.mul(.37)
    const dust=age.mul(.36).add(grain).add(.13).add(gutter.mul(smoothstep(.46,.79,fines.r.mul(.6).add(speck.mul(.4)))).mul(1.6)).sub(shoulder)
    const bare=age.mul(1.14).add(polish.mul(.16)).sub(.17).sub(shoulder)
    colour.mulAssign(max(.28,mix(bare,dust,dusty).add(1)))
    colour.mulAssign(tar.mul(-.78).add(1))
    // A rut is a finger deep. Its sides turn to a low sun, and away from it.
    const beside=(e:number,f:number)=>rutAt(p.add(vec2(e,f))).r.sub(marks.r)
    lean.addAssign(vec2(beside(.25,0),beside(0,.25)).mul(.075).mul(lanes).add(edges))
    albedo.assign(mix(colour,metal,iron))
    lean.mulAssign(iron.oneMinus())
    tar.assign(max(tar.mul(iron.oneMinus()),polish.mul(.36)))
  }
  return {albedo,lean,height,polish,tar,iron,lay}
}
