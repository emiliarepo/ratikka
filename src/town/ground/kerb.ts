import type {Node,TextureNode} from 'three/webgpu'
import type {Lines} from './edges/laid.js'
import {BELOW,MOST} from './edges/lines.js'
import {If,abs,bool,cameraPosition,cos,dot,float,floor,fract,ivec2,length,max,min,mix,select,sin,smoothstep,step,vec2,vec3} from 'three/tsl'
import {GREY,RED,SAWN} from './stones.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>

/** Metres that a pavement stands above the street, and that its stone is wide. */
export const HEIGHT=MOST,STONE=.145
/** Metres to either side of a kerb within which the edge map knows how far it is. */
const KNOWN=.48
/** Metres from the eye at which a kerb is as thin as a pixel. */
const FAR=160

export interface Kerb {
  /** Metres from the kerb, less than zero on the street. */
  away:F
  /** The share of the pixel that is stone, and the share that is the upright face of it. */
  stone:F;face:F
  /** The share of the sun that the stone keeps from the street beside it. On its front, what `frontSun` leaves. */
  shade:F
  colour:V3
  /** Which way the face looks. */
  lean:V2
  /** 1 beside a strip that is too narrow to be raised. It is setts, level with the street. */
  flush:F
  /** 1 where the stone lies as low as the street, 0 where it stands. Nothing gathers at the foot of a low one. */
  low:F
}
/** Granite of the street. `lot` and `tone`, from 0 to 1, tell one stone from the next, and `crystals` and `clouds` are noise 3 mm and 1 cm wide. */
export const graniteOf=(lot:F,tone:F,crystals:V3,clouds:V3)=>
  mix(vec3(...GREY),vec3(...RED),lot).mul(SAWN).mul(tone.mul(.34).add(.8)).mul(crystals.r.sub(.5).mul(.8).add(clouds.r.sub(.5).mul(.45)).add(1))
    .mul(smoothstep(.1,.26,crystals.g).mul(.55).add(.45)).mul(vec3(1).add(vec3(.14,0,-.08).mul(clouds.g.sub(.5))))
/** A stone of a kerb. Nearly all are grey. One in twelve is the red granite of the coast, so that few stand side by side. */
export const kerbGranite=(lot:F,tone:F,crystals:V3,clouds:V3)=>graniteOf(smoothstep(.91,.97,lot),tone,crystals,clouds)
/** Street grime, as grey as the asphalt. */
const GRIME=[.054,.051,.0475] as const
/** What the street leaves on the upright side of a kerb: grey grime on its foot, up to 3 or 4 cm. `up` is metres above the street. All above is the granite of the top. */
export const soiledFace=(granite:V3,up:F,speck:F,patina:F)=>
  mix(granite.mul(.92),vec3(...GRIME),smoothstep(.012,.04,up.add(speck.sub(.5).mul(.02)).add(patina.sub(.5).mul(.014))).oneMinus().mul(.65))
/** How far the light from around sees the upright side lean back, as what is added to a normal that points up: 25 degrees, and more at night, when the
 * lamps stand behind it. */
export const frontLean=(night:F)=>mix(2.14,1.2,night)
/** What the front gets of the sun, as a share of what it would get if it leaned back like that. So the sun meets an upright stone, and one that
 * looks away from it lies in the shade. `way` points to the pavement. */
export function frontSun(way:V2,sun:V3,night:F){
  const lean=frontLean(night),towards=dot(way,sun.xz).negate().max(0)
  return towards.mul(length(vec2(1,lean))).div(sun.y.max(0).add(towards.mul(lean)).max(.05))
}
/** How bright the light from around is on the front, at least and at most, as a share of that on the top. A photograph has a darker front under every sky, but the grid
 * of bounced light is too coarse for a side 12 cm high: beside a sunlit street it found more light there than on the top. */
const DIMMEST=.6,BRIGHTEST=.72
/** What a sunlit street throws back at the front, as a share of the sun on the top. */
const BACK=.13
/** The light from around on the front of a kerb: `own` as the grid has it for that side, `above` what comes to the top and how far that is known. It keeps the hue of
 * the top, so that both are sides of one stone. In the shade of a clear day, where nearly all light is the blue of the sky, more of that comes in below, as on the
 * asphalt. Where the sun has `reached` the street, that lights a front which looks away from the sun, or it is a navy stripe beside a bright top. `sun` is what the sun
 * gives to level ground. */
export function frontSky(own:V3,{albedo,above,sun,reached}:{albedo:V3;above:V4;sun:V3;reached:F}){
  const bright=(c:V3)=>dot(c,vec3(.2126,.7152,.0722)),top=mix(own,albedo.mul(above.rgb),above.w),blue=smoothstep(1.2,1.38,above.b.div(above.r.max(1e-4))).mul(reached.oneMinus())
  return top.mul(bright(own).div(bright(top).max(1e-5)).clamp(DIMMEST,BRIGHTEST)).mul(mix(vec3(1),vec3(1.31,1.47,1.62),blue)).add(albedo.mul(sun).mul(reached).mul(BACK))
}
/** One stone of a row, for the kerbs in the ground and those that the map brings as shapes. `along` is metres along the row, `behind` metres to the back of the stone and
 * `up` metres above the street. `edge` is metres from the front edge, below zero on the upright side. `ahead` and `pixel` are how far the next pixel is along the row and across it. */
export function stoneOf({along,row,chance,ahead,behind,pixel,end=float(1)}:{along:F;row:F;chance:(cell:V2)=>F;ahead:F;behind:F;pixel:F;/** Metres to the end of the row. */end?:F}){
  // Stones are a metre long, give or take a hand.
  const cut=(n:F)=>n.add(chance(vec2(n.mod(32),7)).sub(.5).mul(.26)),middle=floor(along.add(.5)).toVar(),there=cut(middle).toVar()
  const own=select(along.lessThan(there),middle.sub(1),middle).toVar(),lot=chance(vec2(own.mod(32),row)).toVar(),gap=min(abs(along.sub(there)),end).toVar()
  const seam=(d:F,wide:number,step:F)=>smoothstep(wide*.4,step.max(wide*.6).add(wide*.4),d).oneMinus().mul(float(wide).div(step.max(wide)))
  /** Granite, each stone a little different, with a dark joint after it and sand between its back and the slabs. `face` is the share that is the upright side. */
  const paint=({up,face,edge,speck,patina,crystals,clouds}:{up:F;face:F;edge:F;speck:F;patina:F;crystals:V3;clouds:V3})=>{
    const joint=max(seam(gap,.007,ahead),seam(abs(behind),.009,pixel).mul(.8)),granite=kerbGranite(lot,lot.mul(7.3).fract(),crystals,clouds)
    // Wheels and ploughs keep the edge itself pale, a finger wide and broken here and there.
    const rubbed=smoothstep(-.005,.001,edge).mul(smoothstep(.008,.016,edge).oneMinus()).mul(smoothstep(.36,.52,speck.mul(.7).add(patina.mul(.3)))).mul(float(.014).div(pixel).min(1))
    return mix(granite,soiledFace(granite,up,speck,patina),face).mul(rubbed.mul(.45).add(1)).mul(joint.mul(-.75).add(1))
  }
  return {lot,gap,paint}
}
/** Setts of a hand's width that lie flush in a strip too narrow to be raised, with sand between them. Their ends reach unevenly into the
 * asphalt. Gives the colour, how much of the place they cover and how the stone leans. */
export function flushSetts({p,away,pixel,chance,crystals,clouds}:{p:V2;away:F;pixel:F;chance:(cell:V2)=>F;crystals:V3;clouds:V3}){
  const size=.112,row=vec2(p.x.mul(.998).sub(p.y.mul(.055)),p.x.mul(.055).add(p.y.mul(.998))).div(size).toVar()
  const cell=vec2(row.x.add(fract(floor(row.y).mul(.5))),row.y).toVar(),own=floor(cell).toVar(),lot=chance(own).toVar(),tone=chance(own.add(37)).toVar()
  const from=fract(cell).sub(.5).toVar(),edge=float(.5).sub(max(abs(from.x),abs(from.y))).mul(size).sub(tone.mul(.006)).toVar()
  const seen=smoothstep(.02,.07,pixel).oneMinus().toVar(),stone=smoothstep(-.002,pixel.max(.004).add(.004),edge)
  const sand=vec3(.115,.097,.074).mul(crystals.b.mul(.7).add(.65))
  const colour=mix(sand,graniteOf(lot,tone,crystals,clouds).mul(smoothstep(0,.02,edge).mul(.3).add(.75)),mix(.8,stone,seen))
  const reach=away.add(lot.sub(.5).mul(.1).mul(seen)).toVar(),covered=smoothstep(pixel.negate().sub(.004),pixel.add(.004),reach)
  return {colour,covered,lean:from.mul(smoothstep(.006,.024,edge).oneMinus()).mul(seen).mul(.9)}
}
/** Whether stone lies as a strip between two lanes, about a metre wide at most. The map holds it in squares and has no distance to its edge. */
export function dividing(land:TextureNode,uv:V2,factor:F){
  const street=(x:number,y:number)=>{
    const id=floor((land.load(ivec2(floor(uv.add(vec2(x,y).mul(factor)).add(1).max(vec2(0))))) as unknown as V4).r.mul(255).add(.5))
    return id.equal(7).or(id.equal(13)).or(id.equal(22)).or(id.equal(25))
  }
  return ([[1.1,0],[0,1.1],[.78,.78],[.78,-.78]] as const).map(([x,y])=>street(x,y).and(street(-x,-y))).reduce((any,both)=>any.or(both))
}
/** The stones between street and pavement, 11 cm high. The ground is flat there, and everybody walks on it as it is. So this asks where the line
 * from the eye would meet the top of the stone or its face, and paints that. Seen from the pavement a kerb shows only its top. */
export function kerbStones({lines,origin,p,height,across,down,dry,reach,sun,night,speck,patina,crystals,clouds,chance}:{lines:Lines;origin:V3;p:V2;height:F
  across:V2;down:V2;dry:F;reach:F;sun:V3;night:F;speck:F;patina:F;crystals:V3;clouds:V3;chance:(cell:V2)=>F}):Kerb{
  const away=float(-KNOWN).toVar(),stone=float(0).toVar(),face=float(0).toVar(),shade=float(0).toVar(),colour=vec3(0).toVar(),lean=vec2(0).toVar(),flush=float(0).toVar(),low=float(0).toVar()
  // As far above the ground, the line from the eye is this much closer.
  const shift=p.sub(cameraPosition.xz).mul(HEIGHT).div(cameraPosition.y.sub(height).max(HEIGHT*3)).toVar()
  const near=bool(false).toVar(),way=vec2(1,0).toVar(),k0=float(-KNOWN).toVar(),k1=float(-KNOWN).toVar(),tall=float(0).toVar(),along=float(0).toVar(),level=bool(false).toVar(),mapped=bool(false).toVar()
  If(dry.greaterThan(0).and(reach.lessThan(FAR)),()=>{
    // Far off it is a long way from the foot of that line to its top, and the kerb may lie between them.
    for(const part of [0,1,.5])If(near.not(),()=>{
      const from=shift.mul(part),seen=lines.kerbAt(p.sub(origin.xy).sub(from))
      If(seen.laid,()=>{
        near.assign(true)
        way.assign(seen.way)
        tall.assign(seen.tall)
        level.assign(seen.level)
        // It is one straight line from here on.
        k0.assign(seen.away.add(dot(way,from)))
        k1.assign(k0.sub(dot(way,shift).mul(tall)))
        along.assign(seen.along.add(dot(vec2(way.y,way.x.negate()),from)))
      })
      if(!part)If(seen.mapped,()=>{
        mapped.assign(true)
        way.assign(seen.way)
        k0.assign(seen.away)
        tall.assign(seen.tall)
      })
    })
    away.assign(k0)
    low.assign(select(near.or(mapped),smoothstep(.2,.5,tall).oneMinus(),0))
  })
  // The sun has to come over the stone to reach the street beside it. A low one throws a longer shadow than the lines reach, so it fades out before that.
  const shadow=(tall:F,share:(d:F)=>F)=>share(away.add(dot(way,sun.xz).mul(HEIGHT).mul(tall).div(max(sun.y,.06)))).mul(share(away).oneMinus()).mul(smoothstep(-.88,-.6,away))
  If(near.and(level),()=>{flush.assign(1)})
  If(near.and(level.not()),()=>{
    const ahead=abs(dot(vec2(way.y,way.x),vec2(across.x,across.y.negate()))).add(abs(dot(vec2(way.y,way.x),vec2(down.x,down.y.negate())))).toVar()
    const pixel=max(abs(dot(way,across)).add(abs(dot(way,down))),.0015).toVar()
    const {lot,gap,paint}=stoneOf({along,row:floor(p.x.add(p.y).div(256)),chance,ahead,behind:k1.sub(STONE),pixel})
    // No two stones were set in quite the same line, and ploughs break pieces off their edges and ends.
    const chip=smoothstep(.68,.84,speck.add(smoothstep(.05,.005,gap).mul(.2))).mul(.011)
    // It may stand out over the street, never back from it, or a line of pavement would show at its foot.
    const off=lot.mul(.007).toVar()
    const share=(d:F)=>d.div(pixel).add(.5).clamp(0,1)
    k0.addAssign(off)
    k1.assign(min(k0,k1.add(off).sub(chip).add(lot.mul(5.1).fract().sub(.5).mul(.07).mul(k0.sub(k1)))))
    const top=share(k1).sub(share(k1.sub(STONE))).toVar()
    face.assign(share(k0).sub(share(k1)).max(0))
    stone.assign(top.add(face).min(1))
    const up=k0.div(k0.sub(k1).max(.001)).clamp(0,1),front=face.div(stone.max(.001)).toVar()
    const upright=front.mul(low.oneMinus()).toVar()
    colour.assign(paint({up:up.mul(tall).mul(HEIGHT),face:upright,edge:k1,speck,patina,crystals,clouds}))
    // A low stone has a joint of a centimetre before it, not a dark side.
    colour.mulAssign(smoothstep(.004,pixel.max(.006).add(.004),k0).oneMinus().mul(float(.01).div(pixel).min(1)).mul(low).mul(-.4).add(1))
    // The front edge is worn round, so it takes light from the sky and from the street.
    const round=smoothstep(0,.014,k1).oneMinus().mul(smoothstep(0,.012,pixel).oneMinus().mul(.6).add(.4))
    lean.assign(way.negate().mul(mix(round.mul(round).mul(1.3),frontLean(night),upright)))
    face.mulAssign(low.oneMinus())
    shade.assign(mix(shadow(tall,share).mul(low.mul(-.6).add(1)),frontSun(way,sun,night).oneMinus(),face))
  })
  If(near.not().and(mapped),()=>{
    // The stone is a shape of its own here. The street beside it has the same dirt and shade.
    const pixel=max(abs(dot(way,across)).add(abs(dot(way,down))),.0015).toVar()
    // As far as the street reaches below it, or a pale line shows between the stone and its shade.
    away.assign(select(k0.lessThan(BELOW),k0.min(-.004),k0))
    shade.assign(shadow(tall,d=>d.div(pixel).add(.5).clamp(0,1)))
  })
  return {away,stone,face,shade,colour,lean,flush,low}
}

/** What lies at the foot of a kerb: sand of the winter in tongues of its own width, damp dirt right at the stone, and a weed here and there.
 * All of it is grains, so none of it has a soft edge. */
export function gutterDirt(albedo:V3,{away,flush,patina,scatter,speck,fines,dry,pixel}:{away:F;flush:F;patina:F;scatter:F;speck:F;fines:V3;dry:F;pixel:F}){
  const wide=patina.mul(.42).add(scatter.mul(.3)).sub(.2).max(.03).toVar(),here=smoothstep(-KNOWN+.01,-.38,away)
  const grains=fines.g.mul(.6).add(speck.mul(.4)).oneMinus().toVar(),soft=mix(.1,.45,smoothstep(.008,.05,pixel)),over=(share:F)=>smoothstep(soft.negate(),soft,share.sub(grains))
  const ramp=smoothstep(wide.negate(),0,away).toVar(),sand=over(ramp.mul(ramp).mul(.95)).mul(here).toVar()
  const damp=patina.mul(.13).add(speck.mul(.05)).sub(.02).max(.012),dirt=over(smoothstep(damp.negate().sub(.03),-.004,away).mul(1.1))
  const weed=smoothstep(-.05,-.015,away).mul(smoothstep(.71,.75,patina.mul(.6).add(speck.mul(.4)))).mul(smoothstep(.46,.56,fines.b))
  const pale=vec3(.15,.128,.1).mul(fines.r.mul(.9).add(.5))
  const covered=mix(mix(albedo,pale.mul(mix(.5,1,dry)),sand.mul(.72)),vec3(.04,.035,.029),dirt.mul(.72))
  return mix(albedo,mix(covered,vec3(.045,.06,.026).mul(fines.g.add(.5)),weed),flush.oneMinus())
}

/** Leaves on the ground, at most one to a square of 16 cm, each with a tip, a stalk and a rib. `share` is how many squares have one. */
export function fallenLeaves({p,share,pixel,chance}:{p:V2;share:F;pixel:F;chance:(cell:V2)=>F}){
  const size=.16,grid=p.div(size).toVar(),cell=floor(grid).toVar(),lot=chance(cell).toVar(),tone=chance(cell.add(19)).toVar(),turn=chance(cell.add(71)).mul(6.283).toVar()
  const from=fract(grid).sub(.5).mul(size).sub(vec2(tone,lot).sub(.5).mul(.03)).toVar(),way=vec2(cos(turn),sin(turn)).toVar()
  const along=dot(from,way).toVar(),aside=dot(from,vec2(way.y.negate(),way.x)).toVar(),half=tone.mul(.016).add(.03).toVar(),t=along.div(half).toVar(),soft=pixel.max(.0015).toVar()
  const wide=t.mul(t).oneMinus().max(0).mul(t.mul(-.34).add(.58)).mul(half),blade=smoothstep(soft.negate(),soft,wide.sub(abs(aside))).mul(step(abs(t),1))
  const stalk=smoothstep(0,soft,float(.0016).sub(abs(aside)).add(soft)).mul(step(t,-.9)).mul(step(-1.4,t)).mul(float(.0032).div(soft).min(1))
  const rib=smoothstep(.0008,.003,abs(aside)).mul(.3).add(.7),old=mix(vec3(.13,.078,.038),mix(vec3(.33,.215,.045),vec3(.24,.088,.026),step(.55,tone)),smoothstep(.35,.5,fract(lot.mul(23))))
  return {colour:old.mul(rib).mul(select(aside.greaterThan(0),1.08,.8)),covered:max(blade,stalk).mul(step(chance(cell.add(133)),share))}
}
