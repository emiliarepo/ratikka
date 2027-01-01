import type {Node} from 'three/webgpu'
import {Break,If,Loop,abs,cameraPosition,cos,distance,dot,float,floor,fract,int,ivec2,length,luminance,max,min,mix,mod,select,sign,sin,smoothstep,vec2,vec3,vec4} from 'three/tsl'
import {ASPHALT,MEAN,METRES,askew,rutAt,scan,scanSlope,scanned,widened} from '../../render/materials.js'
import {rutCentre} from '../../render/ruts.js'
import {closedFilm,slabFilm} from '../../render/rainlight/road-film.js'
import {CRACK,DEPTHS,LID,NET,OIL,PATCH,SEAM,SLAB,YEAR} from './repairs.js'
import {listed,placed,row,two} from './shelf.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>

/** The colour of cast iron, rusty in the hollows and rubbed bright by tyres. */
const IRON=vec3(.047,.042,.037)
/** Asphalt that has lain for years, as a share of the palette. It is a warm grey, and paint on it is more than twice as bright. */
const AGED=vec3(.58,.575,.545)
const CONCRETE=vec3(.082,.078,.0685),RUST=vec3(.05,.0405,.0305),BITUMEN=vec3(.019,.018,.017),WEEDS=vec3(.05,.056,.03)
/** How much paler dust and years of sun make dry asphalt by day. It gives back a tenth of the light then, and half as much when wet or by lamplight. */
const PALE=.6
/** The slots of a grate end before its frame, in metres from the middle. */
const FRAME=.19
/** Metres from the eye beyond which nobody can tell what lies in the road. */
const FAR=112

interface Mark {
  /** What it is, the number that says more about it, and one of its own from 0 to 1. */
  kind:F;value:F;seed:F
  /** Years since it was made, and the metres that it lies below the road. */
  age:F;deep:F
  /** Which way it lies and which way is across, half its size, and how far the place is from its middle along those two. */
  t:V2;side:V2;half:V2;at:V2
}
/** Go through what `packMarks` wrote down for the square of a place. */
function marksAt(p:V2,reach:F,visit:(mark:Mark)=>void){
  If(reach.lessThan(FAR),()=>listed(p,0,first=>{
    const shape=row(first.add(1)).toVar(),kind=row(first.add(2)).toVar(),last=row(first.add(3)).toVar(),seed=last.x.div(255).toVar()
    const turn=two(shape.x,shape.y).mul(Math.PI*2/65535).toVar(),t=vec2(cos(turn),sin(turn)).toVar(),side=vec2(t.y.negate(),t.x)
    const half=vec2(two(shape.z,shape.w),two(kind.x,kind.y)).div(1000).toVar(),from=p.sub(rutCentre).sub(placed(row(first))).toVar()
    visit({kind:kind.z,value:kind.w,seed,age:last.y.div(YEAR).toVar(),deep:last.z.sub(128).div(DEPTHS).toVar(),t,side,half,at:vec2(dot(from,t),dot(from,side)).toVar()})
  }))
}

/** A lid or a grate: how much of the pixel it covers, and its iron. `disc` gives the same for the place around it, out to a radius for a lid and a
 * border for a grate. */
function ironwork(round:Node<'bool'>,half:V2,at:V2,foot:V2,rough:F){
  const far=length(at).max(.01).toVar(),blur=dot(foot,abs(at)).div(far).max(.002).toVar(),fine=max(foot.x,foot.y)
  const box=(half:V2)=>{
    const part=half.sub(abs(at)).div(foot).add(.5).clamp(vec2(0),min(half.mul(2).div(foot),vec2(1)))
    return part.x.mul(part.y)
  }
  const disc=(radius:number,hem:number)=>select(round,float(radius).sub(far).div(blur).add(.5).clamp(0,1).mul(min(1,float(radius*2).div(fine))),box(half.add(hem)))
  // The pattern of a lid, and the slots of a grate. Further off they are one grey.
  const clear=smoothstep(.012,.04,fine).oneMinus()
  const stud=abs(fract(at.div(.062)).sub(.5)),knobs=smoothstep(.2,.32,max(stud.x,stud.y)).mul(select(far.lessThan(.235),1,0))
  const slot=smoothstep(.24,.3,abs(fract(at.x.div(.062)).sub(.5))).oneMinus().mul(select(max(abs(at.x),abs(at.y)).lessThan(FRAME),1,0))
  const relief=select(round,mix(.12,knobs.mul(-.45).add(smoothstep(.24,.25,far).mul(smoothstep(.262,.268,far).oneMinus()).mul(-.6)).add(.16),clear),mix(-.42,slot.mul(-.94).add(.1),clear))
  return {plate:disc(.29,0).toVar(),cast:IRON.mul(relief.add(1)).mul(rough.mul(.5).add(.75)),disc,far}
}
/** The lid or the grate in the setts of a place. The setts around it are cut, and a lid has a ring of them. */
export function ironAmong(p:V2,x:V2,y:V2,reach:F,rough:F){
  const plate=float(0).toVar(),metal=vec3(0).toVar(),from=vec2(9,0).toVar(),off=float(9).toVar(),round=float(0).toVar(),seed=float(0).toVar()
  marksAt(p,reach,mark=>{If(mark.kind.greaterThanEqual(LID),()=>{
    const {t,side,half,at}=mark,lid=mark.kind.equal(LID).toVar(),foot=max(vec2(abs(dot(x,t)).add(abs(dot(y,t))),abs(dot(x,side)).add(abs(dot(y,side)))),vec2(.002)).toVar()
    const {plate:own,cast,far}=ironwork(lid,half,at,foot,rough),box=abs(at).sub(half).toVar()
    metal.assign(mix(metal,cast,own))
    plate.assign(max(plate,own))
    const gone=select(lid,far.sub(.3),max(box.x,box.y)).toVar()
    If(gone.lessThan(off),()=>{
      off.assign(gone)
      from.assign(select(lid,t.mul(at.x).add(side.mul(at.y)),select(box.x.greaterThan(box.y),t.mul(sign(at.x)),side.mul(sign(at.y)))))
      round.assign(select(lid,1,0))
      seed.assign(mark.seed)
    })
  })})
  return {plate,metal,/** The way from its middle, or from its side. */from,/** Metres to its frame. */off,round,seed}
}
export type Iron=ReturnType<typeof ironAmong>

/** The cracks between the crumbs of a broken road, from 0 to 1: `at` in crumbs, and `fine` how much of one a pixel holds. */
function netted(at:V2,fine:F){
  const cell=floor(at).toVar(),near=float(9).toVar(),next=float(9).toVar()
  Loop(9,({i}:{i:Node<'int'>})=>{
    const own=cell.add(vec2(mod(float(i),3).sub(1),floor(float(i).div(3)).sub(1))).toVar(),k=dot(own,vec2(127.1,311.7))
    const far=distance(at,own.add(fract(sin(vec2(k,k.add(57.3))).mul(4375.85)))).toVar()
    next.assign(min(next,max(near,far)))
    near.assign(min(near,far))
  })
  return smoothstep(fine.mul(.5).add(.05),fine.mul(1.5).add(.14),next.sub(near)).oneMinus()
}
/** What people repaired in the asphalt, and what it suffered, from `packMarks`. Every edge is as sharp as the pixel is small, and fades before it could flicker:
 * `x` and `y` say how far the place moves from one pixel to the next. `rough` is noise some centimetres wide. */
function repaired({p,x,y,reach,rough}:{p:V2;x:V2;y:V2;reach:F;rough:F}){
  const tone=float(1).toVar(),tar=float(0).toVar(),smooth=float(0).toVar(),iron=float(0).toVar(),metal=vec3(0).toVar(),lean=vec2(0).toVar(),warm=float(0).toVar()
  const strip=float(0).toVar(),slab=vec3(0).toVar(),/** Metres below the even road, where water stands first. */sunk=float(0).toVar()
  const near=smoothstep(82,FAR,reach).oneMinus().toVar()
  marksAt(p,reach,({kind,value,seed,age,deep,t,side,half,at})=>{
    /** How far the place moves in a pixel, along the mark and across it. */
    const foot=max(vec2(abs(dot(x,t)).add(abs(dot(y,t))),abs(dot(x,side)).add(abs(dot(y,side)))),vec2(.002)).toVar()
    /** The share of the pixel that lies within a box. */
    const within=(half:V2,at:V2,foot:V2)=>{
      const part=half.sub(abs(at)).div(foot).add(.5).clamp(vec2(0),min(half.mul(2).div(foot),vec2(1)))
      return part.x.mul(part.y)
    }
    If(kind.equal(SLAB),()=>{
      // The next slab goes on within the pixel, so only the sides are soft.
      const inside=within(half.add(vec2(foot.x,0)),at,foot).mul(near).toVar(),off=abs(at.y).toVar()
      const line=(middle:F|number,wide:number)=>float(wide).sub(abs(off.sub(middle))).div(foot.y).add(.5).clamp(0,min(1,float(wide*2).div(foot.y)))
      // Rubber lies along the rails and bitumen in the joints. Brakes and wheels stain what is beside them, and grease drips between.
      const joint=within(vec2(.011,half.y),at.add(vec2(half.x,0)),foot).mul(select(value.greaterThan(0),1,0))
      // Wheels grind a brown dust that rain washes against the rail. It lies a hand wide, wider where the slab is low, and in tongues. An even band
      // half a metre wide looked sprayed on.
      const tongue=smoothstep(.3,.75,rough),stain=max(0,abs(off.sub(.5)).sub(.05)).div(tongue.mul(.1).add(.045)).negate().exp().mul(tongue.mul(.45).add(.35)),grease=smoothstep(.04,.34,off).oneMinus().mul(smoothstep(.15,.65,rough))
      const cast=CONCRETE.mul(seed.mul(.52).add(.72)).mul(rough.sub(.5).mul(.22).add(1)).mul(grease.mul(-.3).add(1))
      // Some slabs were broken up for a pipe and closed with asphalt.
      const opened=within(vec2(half.x.mul(fract(seed.mul(5.3)).mul(.4).add(.25)),.4),at.sub(vec2(half.x.mul(fract(seed.mul(9.1)).sub(.5)),0)),foot).mul(select(fract(seed.mul(23.7)).greaterThan(.84).and(half.x.greaterThan(1.6)),1,0))
      const grown=max(within(vec2(.035,half.y),at.add(vec2(half.x,0)),foot).mul(select(value.greaterThan(0),1,0)),line(half.y.sub(.02),.03)).mul(smoothstep(.63,.75,rough))
      const whole=mix(mix(mix(mix(cast,RUST,stain),vec3(.047,.043,.039).mul(rough.mul(.5).add(.8)),opened.mul(.9)),BITUMEN,max(line(.5,.07),joint).mul(.88)),WEEDS,grown.mul(.6))
      slab.assign(mix(whole,slab,strip.mul(inside.oneMinus())))
      // Between the concrete and the road runs a joint that is filled again and again.
      tar.assign(max(tar,within(half.add(vec2(foot.x,.05)),at,foot).mul(near).mul(smoothstep(.2,.4,rough))))
      strip.assign(max(strip,inside))
    }).ElseIf(kind.equal(PATCH),()=>{
      // A saw cuts straight, but year by year crumbs break from the edge.
      const eaten=half.add(rough.sub(.5).mul(age.div(12).min(1).mul(.05).add(.02))).toVar(),lane=half.y.greaterThan(1.3)
      const inside=within(eaten,at,foot).mul(near).toVar(),own=value.div(128).toVar()
      // Bitumen closes the cut. Tyres pull it off, and in time it cracks and comes away in pieces. A lane that a machine laid has none.
      const wide=mix(.006,.017,seed.mul(seed)),holds=age.mul(.022).min(.3).add(.3)
      const seam=within(eaten.add(wide),at,foot).sub(within(eaten.sub(wide),at,foot)).mul(near).mul(smoothstep(holds,holds.add(.2),rough.add(seed.mul(.2)))).mul(select(lane,.12,1))
      // Its floor lies deeper or higher than the road, and the edge between them leans.
      const edge=eaten.sub(abs(at)),slope=vec2(smoothstep(.02,.16,edge.x),smoothstep(.02,.16,edge.y)).oneMinus().mul(at.sign()).mul(inside).mul(deep.mul(-8))
      sunk.assign(mix(sunk,sunk.add(deep),inside))
      lean.addAssign(t.mul(slope.x).add(side.mul(slope.y)))
      tone.assign(mix(tone,own,inside))
      smooth.assign(mix(smooth,own.oneMinus().mul(2).clamp(0,1),inside))
      tar.assign(mix(tar,0,inside))
      tar.assign(max(tar,seam))
    }).ElseIf(kind.equal(NET),()=>{
      // It is worst in the middle and runs out in single cracks. The crumbs are as large as a hand, and what they stand on has given way.
      const from=length(at.div(half)),soft=smoothstep(.35,1,from.add(rough.sub(.5).mul(.7))).oneMinus().mul(near).toVar()
      If(soft.greaterThan(.01),()=>{
        const fine=max(foot.x,foot.y).div(.13).toVar(),clear=smoothstep(.35,1,fine).oneMinus(),lines=mix(.3,netted(at.div(.13).add(seed.mul(60)).add(rough.mul(.5)),fine),clear).mul(soft)
        tone.mulAssign(lines.mul(-.55).add(1))
        sunk.addAssign(deep.mul(soft).add(lines.mul(.006)))
        lean.subAssign(t.mul(at.x.div(half.x)).add(side.mul(at.y.div(half.y))).mul(soft).mul(deep.mul(5)))
      })
    }).ElseIf(kind.equal(OIL),()=>{
      // It has no edge. Many small drops have run into one dark strip.
      const soft=smoothstep(.1,1,abs(at.y).div(half.y)).oneMinus().mul(smoothstep(.3,1,abs(at.x).div(half.x)).oneMinus()).mul(near)
      const dark=soft.mul(smoothstep(.15,.65,rough)).mul(value.div(-256)).add(1).toVar()
      tone.mulAssign(dark)
      slab.mulAssign(dark)
      tar.assign(max(tar,soft.mul(.25)))
    }).ElseIf(kind.equal(SEAM),()=>{
      // The second strip was laid against the cold side of the first. There the stones are loose, and the joint opens here and there.
      const wander=at.sub(vec2(0,rough.sub(.5).mul(.05))),loose=within(vec2(half.x,.07),wander,foot).mul(near),open=within(vec2(half.x,.005),wander,foot).mul(near).mul(smoothstep(.38,.6,rough))
      tone.mulAssign(loose.mul(-.07).add(1).mul(open.mul(-.5).add(1)))
      sunk.addAssign(loose.mul(.002).add(open.mul(.004)))
    }).ElseIf(kind.lessThanEqual(CRACK),()=>{
      const open=kind.equal(CRACK),phase=seed.mul(40)
      const bent=sin(at.x.mul(1.13).add(phase)).mul(.11).add(sin(at.x.mul(3.1).add(phase.mul(2.3))).mul(.05)).add(sin(at.x.mul(8.7).add(phase.mul(4.1))).mul(.018)).add(rough.sub(.5).mul(.09))
      const ends=smoothstep(0,.9,half.x.sub(abs(at.x)))
      const width=half.y.mul(sin(at.x.mul(2.3).add(phase)).mul(.3).add(1)).mul(select(open,.22,1)).mul(ends.mul(.6).add(.4))
      // Along the line of sight a pixel is long, and the crack bends within it.
      const band=within(vec2(half.x,width),at.sub(vec2(0,bent)),vec2(foot.x,foot.y.add(min(foot.x,.6).mul(.16)))).mul(near).mul(smoothstep(.12,.3,rough.add(seed.mul(.35)).sub(age.mul(.012)))).toVar()
      tar.assign(max(tar,select(open,0,band)))
      sunk.addAssign(select(open,band.mul(.006),band.mul(deep)))
      tone.mulAssign(select(open,band.mul(-.62),0).add(1))
    }).Else(()=>{
      const lid=kind.equal(LID),{plate,cast,disc,far}=ironwork(lid,half,at,foot,rough)
      plate.mulAssign(near)
      // Bitumen and wet dirt lie around the frame.
      const ring=disc(.33,.035).mul(near).sub(plate).max(0)
      tone.mulAssign(ring.mul(-.3).mul(rough.mul(.8).add(.6)).add(1))
      tar.assign(max(mix(tar,0,plate),ring.mul(.3)))
      metal.assign(mix(metal,cast,plate))
      iron.assign(max(iron,plate))
      // Water that runs below keeps three lids in four warm, some of them more.
      warm.assign(max(warm,smoothstep(.3,seed.mul(.5).add(.42),far.add(rough.sub(.5).mul(.22))).oneMinus().mul(select(lid.and(seed.greaterThan(.25)),1,0))))
    })
  })
  return {tone,tar,smooth,iron,metal,lean,strip,slab,warm,sunk}
}

type Repaired=ReturnType<typeof repaired>
/** Asphalt that nobody ever cut. */
const untouched=():Repaired=>({tone:float(1).toVar(),tar:float(0).toVar(),smooth:float(0).toVar(),iron:float(0).toVar(),metal:vec3(0).toVar(),lean:vec2(0).toVar(),strip:float(0).toVar(),slab:vec3(0).toVar(),warm:float(0).toVar(),sunk:float(0).toVar()})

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
  /** Where tyres run and where engines drip, from 0 to 1, on a deck. The map of the wheel tracks holds the street below it. */
  deck?:V2
  /** 1 where wheels run, and 0 on a pavement of the same asphalt. */
  tyres?:F
}
/** The asphalt of a carriageway on Ultra, for the ground and for the decks of bridges, so that one road goes on over the other. Make it outside
 * every branch and `lay` it where there is asphalt. */
export function carriageway(){
  const albedo=vec3(0).toVar(),lean=vec2(0).toVar(),height=float(.6).toVar(),polish=float(0).toVar(),tar=float(0).toVar(),iron=float(0).toVar(),warm=float(0).toVar(),/** How far rain closes over its stones. */closed=float(0).toVar()
  function lay({base,p,x,y,reach,speck,patina,scatter,drift,fines,gutter,water,snow,night,deck,tyres=float(1)}:Place){
    const clean=water.oneMinus().toVar(),wide=max(length(x),length(y)),traffic=(deck??rutAt(p).rg).toVar(),mark=traffic.x,oil=smoothstep(.03,.33,traffic.y)
    const lanes=smoothstep(38,51,distance(cameraPosition.xz,p)).oneMinus().mul(smoothstep(.45,1.4,wide).oneMinus()).mul(snow.oneMinus()).mul(tyres).toVar()
    // No two tyres run on quite the same line, so a lane has no edge.
    // The more tyres the paler, up to the busiest streets.
    const wheel=smoothstep(.04,1.05,mark.add(speck.sub(.5).mul(.12)).add(patina.sub(.5).mul(.24))).mul(lanes).toVar()
    const {tone,tar:sealed,smooth,iron:plate,metal,lean:edges,strip,slab,warm:thawed,sunk}=deck?untouched():repaired({p,x,y,reach,rough:speck.mul(.6).add(patina.mul(.4))})
    polish.assign(mark.mul(lanes))
    tar.assign(sealed)
    iron.assign(plate)
    warm.assign(thawed)
    // The wheel paths show further off in the film than in the colour, as far as the map of them goes.
    const pressed=mark.mul(smoothstep(50,61,distance(cameraPosition.xz,p)).oneMinus()).mul(smoothstep(.7,2.4,wide).oneMinus()).mul(tyres)
    // The joints beside a track bed count, but not the noise that they are made of where it lies under the concrete.
    closed.assign(mix(closedFilm({polish:pressed,speck,patina,scatter,sunk,smooth,tar:sealed.mul(strip.oneMinus()),iron:plate,gutter}),slabFilm(patina),strip))
    // The road ages in broad fields, and dust and drops of tar lie on it.
    const age=patina.mul(.55).add(scatter.mul(.45)).sub(.5),grain=fines.b.sub(.5).mul(.4).add(speck.sub(.5).mul(.17))
    const colour=base.mul(AGED).mul(scatter.sub(.5).mul(.16).add(patina.sub(.5).mul(.14)).add(1)).toVar()
    // Studs wear the tar off the stones, so the lanes turn pale. Water stands in them, and they turn dark.
    colour.mulAssign(mix(wheel.mul(-.32),wheel.mul(.3).sub(.06),clean).add(1))
    // What drips from engines makes one dark strip along the middle of the lane, in places.
    colour.mulAssign(oil.mul(lanes).mul(smoothstep(.12,.6,speck.mul(.3).add(scatter.mul(.7)))).mul(-.36).add(1))
    // Light stones stand in the road where the tar is gone. A new patch hides them all.
    const visible=smoothstep(12,37,reach).oneMinus().mul(scanned),/** The sand and the pebbles in the concrete of a track. */sand=float(1).toVar()
    If(visible.greaterThan(0),()=>{
      const metres=METRES[ASPHALT],layer=float(ASPHALT),at=askew(p).add(drift.sub(.5).mul(.34)).div(metres).toVar(),u=askew(x).div(metres),v=askew(y).div(metres)
      const chips=scan(layer,at,u,v),ground=scan(layer,at,vec2(.036,0),vec2(0,.036))
      const grey=luminance(chips.rgb).sub(luminance(ground.rgb)).mul(2.5).add(MEAN).max(.035).toVar()
      const stones=mix(MEAN,grey,smooth.mul(-.65).add(1)).mul(smoothstep(MEAN*1.2,MEAN*2.1,grey).mul(wheel.mul(.7).add(.3)).mul(smooth.mul(-.7).add(1)).mul(.7).add(1))
      height.assign(mix(.6,chips.w,visible))
      sand.assign(mix(1,mix(MEAN,grey,.55).div(MEAN),visible))
      colour.mulAssign(mix(1,stones.div(MEAN),visible))
      const filled=water.mul(snow.oneMinus()).mul(.0375)
      lean.assign(scanSlope(layer,at,widened(u,filled),widened(v,filled)).mul(.75).mul(polish.mul(-.48).add(1)).mul(visible))
    })
    // Rain fills what has sunk before it covers the road, and leaves it last.
    height.assign(height.sub(sunk.mul(24)).clamp(.02,1))
    colour.assign(mix(colour.mul(tone),slab.mul(sand).mul(mix(1,.6,water)),strip))
    tar.mulAssign(strip.oneMinus())
    // By day the dry road is pale with dust. By night and in rain it is what lies below.
    const dusty=clean.mul(night.oneMinus()),shoulder=gutter.mul(.37)
    const dust=age.mul(.36).add(grain).add(PALE).add(gutter.mul(smoothstep(.46,.79,fines.r.mul(.6).add(speck.mul(.4)))).mul(1.6)).sub(shoulder)
    const bare=age.mul(1.14).add(polish.mul(.16)).sub(.17).sub(shoulder)
    colour.mulAssign(max(.28,mix(bare,dust,dusty).add(1)))
    colour.mulAssign(tar.mul(-.78).add(1))
    // A rut is a finger deep. Its sides turn to a low sun, and away from it.
    const beside=(e:number,f:number)=>rutAt(p.add(vec2(e,f))).r.sub(mark)
    if(!deck)lean.addAssign(vec2(beside(.25,0),beside(0,.25)).mul(.075).mul(lanes).add(edges))
    albedo.assign(mix(colour,metal,iron))
    lean.mulAssign(iron.oneMinus())
    tar.assign(max(tar.mul(iron.oneMinus()),polish.mul(.36)))
  }
  return {albedo,lean,height,polish,tar,iron,warm,closed,lay}
}
