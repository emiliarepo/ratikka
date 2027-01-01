import type {Node} from 'three/webgpu'
import {Break,If,abs,atan,cos,dot,float,floor,fract,length,log2,max,min,mix,mod,normalize,select,sign,sin,smoothstep,step,texture,vec2,vec3,vec4} from 'three/tsl'
import {askew,tyrePaths} from '../../render/materials.js'
import {firstWay,rutCentre} from '../../render/ruts.js'
import {grit} from '../../render/grit.js'
import type {Iron} from './road.js'
import {listed,placed,row,two} from './shelf.js'
import {RUN} from './edges/lines.js'
import {LAP} from './ways.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>

/** Metres of a stone along the street and across it: the large worn setts of streets and tracks, and the small cubes between them. */
export const LARGE=[.125,.19] as const,SMALL=[.1,.1] as const
/** Granite of the coast as light: the grey, the red and the few that are yellow. Beside a photograph a street in the sun is not half as bright
 * as its white houses, and brown. */
export const GREY=[.123,.106,.091] as const,RED=[.162,.111,.087] as const,YELLOW=[.161,.126,.085] as const
/** What rubber and oil leave of that where wheels run. People leave the cubes of a square as they are. With one stone for both, either the Senate Square was dark at
 * noon or a street in the sun was brighter than its pavement, and glowed under its lamps. */
export const DRIVEN=.72
/** How much brighter the same stone is where it was sawn: kerbs and the edges of platforms. */
export const SAWN=1.2
/** What fills the joints nearly to the top: sand, and the dirt that makes it dark. */
export const SAND=[.132,.102,.074] as const,DIRT=[.062,.05,.038] as const
/** Two rows of long blocks lie along a kerb and beside the outer rail, and a ring of setts around a lid: metres along the row and across it. The
 * count along a kerb begins again after `RUN` metres, so whole blocks fit into that. */
export const KERB=[.32,.13] as const,ROWS=2,RING=16
const RIM=[.32,.12] as const,LID=.3,COLLAR=.13
/** Metres of a joint between two setts, where they stand closest and where they stand widest. */
const GAP=[.006,.017] as const
/** Bitumen beside a rail, and rust. */
const BITUMEN=vec3(.021,.0175,.0145),RUST=vec3(.072,.045,.025)

const noise=texture(grit)
/** Four numbers of one stone. `blur` is how many stones fit into a pixel, as a power of two. */
const lotOf=(cell:V2,blur:F=float(0))=>noise.sample(floor(cell).add(.5).div(256)).level(blur) as unknown as V4

/** Where a place lies in its street, so that rows of stones run straight across it and fan out in a bend. Make it outside every branch, `find`
 * it where there are stones. Without a street or a track the rows lie a little askew on the map. */
export function streetWay(){
  const at=vec2(0).toVar(),side=vec2(1,0).toVar(),along=vec2(0,1).toVar(),track=float(0).toVar(),red=float(0).toVar(),rail=float(9).toVar()
  function find(p:V2){
    at.assign(askew(p))
    side.assign(vec2(.998,-.055))
    along.assign(vec2(.055,.998))
    track.assign(0)
    red.assign(.46)
    rail.assign(9)
    const best=float(99).toVar(),from=p.sub(rutCentre).toVar()
    listed(p,firstWay,first=>{
      const c=row(first.add(2)).toVar(),d=row(first.add(3)).toVar(),a=placed(row(first)).toVar(),b=placed(row(first.add(1))).toVar()
      const across=(low:F,high:F)=>{
        const turn=two(low,high).mul(Math.PI*2/65535).toVar()
        return vec2(cos(turn),sin(turn)).toVar()
      }
      const na=across(c.x,c.y),nb=across(c.z,c.w),ahead=from.sub(a).toVar(),left=b.sub(from).toVar()
      // How far the place is from the row at either end.
      const ea=ahead.x.mul(na.y).sub(ahead.y.mul(na.x)).toVar(),eb=left.x.mul(nb.y).sub(left.y.mul(nb.x)).toVar()
      If(min(ea,eb).greaterThan(-.006),()=>{
        const u=ea.div(max(ea.add(eb),.001)).clamp(0,1).toVar(),n=normalize(mix(na,nb,u)).toVar(),long=length(b.sub(a)).toVar()
        // A piece is straight, and the street between its ends is an arc.
        const off=dot(from.sub(mix(a,b,u)),n).add(long.mul(na.x.mul(nb.y).sub(na.y.mul(nb.x))).mul(u).mul(u.oneMinus()).mul(.5)).toVar()
        const rails=d.w.greaterThan(254.5),beyond=max(abs(off).sub(d.z.div(10)),0).toVar()
        If(beyond.lessThan(best.sub(.001)).and(rails.not().or(beyond.equal(0))),()=>{
          best.assign(beyond)
          side.assign(n)
          along.assign(vec2(n.y,n.x.negate()))
          at.assign(vec2(off,two(d.x,d.y).div(1000).add(u.mul(long))))
          track.assign(select(rails,1,0))
          red.assign(select(rails,.4,d.w.div(200)))
        })
        // Where tracks cross, every rail counts.
        If(rails.and(beyond.equal(0)),()=>{rail.assign(min(rail,abs(abs(off).sub(.5))))})
        If(best.equal(0).and(rails.not()),()=>{Break()})
      })
    })
  }
  /** How far a step on the map goes across the street and along it, and the way back. */
  const into=(v:V2)=>vec2(dot(v,side),dot(v,along)),back=(v:V2)=>side.mul(v.x).add(along.mul(v.y))
  return {at,/** Metres to the middle of the nearest rail. */rail,track,red,find,into,back,side,along}
}
export type StreetWay=ReturnType<typeof streetWay>

/** One stone of its row, which lies along x. `at` counts in stones, `size` is their measure in metres. No two are of one length. In a `ring` the
 * last stone lies beside the first. */
function stoneAt(at:V2,size:V2,ring?:Node<'bool'>){
  const turn=(k:F)=>ring?select(ring,k.mod(RING),k):k
  const line=floor(at.y).toVar(),run=at.x.add(line.mul(.5)).add(lotOf(vec2(line,7)).x.sub(.5).mul(.3)).toVar(),k=floor(run).toVar(),f=run.sub(k).toVar()
  const end=(shift:number)=>lotOf(vec2(turn(k.add(shift)),line.add(91))).z.mul(.34).toVar()
  const here=end(0),before=f.lessThan(here),own=vec2(turn(select(before,k.sub(1),k)),line).toVar()
  const low=select(before,end(-1).sub(1),here).toVar(),high=select(before,here,end(1).add(1)).toVar()
  return {own,from:vec2(f.sub(low.add(high).mul(.5)).mul(size.x),fract(at.y).sub(.5).mul(size.y)).toVar(),half:vec2(high.sub(low).mul(.5).mul(size.x),size.y.mul(.5)).toVar()}
}

interface Laid {
  way:StreetWay
  /** The place, how far it moves to the next pixel, and noise as wide as a hand and as three metres. */
  p:V2;x:V2;y:V2;speck:F;patina:F
  /** 1 for the small cubes. */
  small?:F
  /** From 0 to 1, how much water lies on them, and how much snow. */
  water:F;snow:F
  /** Metres from the kerb, less than zero on the street, metres along it, and the way across it to the pavement. */
  kerb?:{away:F;along:F;way:V2}
  /** What lies in the setts here. */
  iron?:Iron
}
/** Setts of granite: flat, worn tops of many colours, and narrow joints full of sand. `height` is .3 in a joint and about .65 on a stone, and `even`
 * is what makes the colour of a stone that of all stones together. */
export function layStones({way,p,x,y,speck,patina,small=float(0),water,snow,kerb,iron}:Laid){
  const {at,track,red,rail}=way,dx=way.into(x).toVar(),dy=way.into(y).toVar(),foot=max(abs(dx).add(abs(dy)),vec2(.0008)).toVar()
  const off=abs(at.x).toVar()
  // Beside the outer rail two rows of long blocks close the bed of a track.
  const rim=track.greaterThan(0).and(off.greaterThan(1.04)).toVar(),size=select(rim,vec2(...RIM),mix(vec2(LARGE[1],LARGE[0]),vec2(SMALL[1],SMALL[0]),small)).toVar()
  const count=float(LAP).div(size.y),uneven=at.y.add(noise.sample(p.mul(2.1/256)).level(float(0)).x.sub(.5).mul(.035)),spot=select(rim,vec2(mod(at.y,LAP).div(size.x),off.sub(1.04).div(size.y).add(sign(at.x).mul(20)).add(40)),vec2(at.x.div(size.x),mod(uneven.div(size.y),count))).toVar()
  /** The way along the row of a stone and the way across it. `spare` is how many metres are left to the edge of what was cut, which lies `cut`. */
  const run=select(rim,way.along,way.side).toVar(),rise=select(rim,way.side.mul(sign(at.x)),way.along).toVar(),spare=float(9).toVar(),cut=vec2(1,0).toVar()
  if(kerb)If(kerb.away.greaterThan(-1).and(kerb.away.lessThan(.1)),()=>{
    const back=kerb.away.negate().max(0).toVar(),bed=KERB[1]*ROWS
    If(back.lessThan(bed),()=>{
      size.assign(vec2(...KERB))
      spot.assign(vec2(kerb.along.mod(RUN).div(size.x),back.div(size.y).add(90)))
      run.assign(vec2(kerb.way.y,kerb.way.x.negate()))
      rise.assign(kerb.way.negate())
    }).Else(()=>{
      spare.assign(back.sub(bed))
      cut.assign(kerb.way.negate())
    })
  })
  const ring=iron?iron.round.greaterThan(0).and(iron.off.lessThan(COLLAR)).toVar():undefined
  if(iron&&ring)If(iron.off.lessThan(1),()=>{
    const out=normalize(iron.from.add(1e-5)).toVar()
    If(ring,()=>{
      size.assign(vec2(Math.PI*(2*LID+COLLAR)/RING,COLLAR))
      spot.assign(vec2(atan(out.y,out.x).mul(RING/2/Math.PI),iron.off.div(COLLAR).clamp(0,.999).add(floor(iron.seed.mul(60)).add(100))))
      run.assign(vec2(out.y.negate(),out.x))
      rise.assign(out)
      spare.assign(9)
    }).Else(()=>{
      const left=iron.off.sub(iron.round.mul(COLLAR)).toVar()
      If(left.lessThan(spare),()=>{
        spare.assign(left)
        cut.assign(out)
      })
    })
  })
  const onto=(v:V2)=>vec2(dot(v,run),dot(v,rise)),wide=max(abs(onto(x)).add(abs(onto(y))),vec2(.0008)).toVar()
  const {own,from,half}=stoneAt(spot,size,ring),fit=wide.div(size).toVar()
  // Along the street a pixel covers many stones, and across it only a part of one. Three reads in a line keep them apart for longer.
  const blur=log2(max(max(min(fit.x,fit.y),max(fit.x,fit.y).mul(.35)),.01)).max(0).toVar()
  const lot=lotOf(own,blur).toVar(),more=lotOf(own.add(vec2(37,111)),blur).toVar(),aside=(share:number)=>lotOf(own.add(floor(fit.mul(share).add(.5))),blur)
  const mixed=lot.add(aside(-.34)).add(aside(.34)).div(3).toVar()
  /** Grain as wide as a crystal, a thumbnail and a finger. */
  const grain=(scale:number)=>noise.sample(p.mul(scale/256)).grad(x.mul(scale/256),y.mul(scale/256)) as unknown as V4
  const crystals=grain(330).toVar(),clouds=grain(71).toVar(),rough=grain(27).toVar()
  // Rows can be told apart for longer than single stones, and both fade before they could flicker.
  const rows=smoothstep(.45,1.15,fit.y).oneMinus().toVar(),single=smoothstep(.45,1.15,fit.x).oneMinus().mul(rows).toVar()
  const gap=mix(GAP[0],GAP[1],lot.z).toVar()
  // The outline of a stone that hammers split and tyres rounded.
  const round=lot.w.mul(.016).add(.016),q=abs(from).sub(half).add(gap.mul(.5)).add(round).toVar(),corner=max(q,0).toVar()
  const inside=round.sub(length(corner)).sub(min(max(q.x,q.y),0)).add(rough.x.add(clouds.y.mul(.35)).sub(.675).mul(.015)).toVar()
  if(kerb||iron){
    // A stone at the end of its row is cut to fit. Where less than half a hand would be left of it, the hole is filled with sand.
    const lies=onto(cut),left=spare.sub(dot(from,lies)).add(dot(half,abs(lies)))
    inside.assign(min(inside,min(spare.sub(gap.mul(.5)),left.sub(.05))))
  }
  const edge=select(min(q.x,q.y).greaterThan(0),normalize(corner.add(1e-5)),select(q.x.greaterThan(q.y),vec2(1,0),vec2(0,1))).toVar()
  const share=(inside:F,foot:F)=>float(.5).sub(inside.div(foot)).clamp(0,min(gap.div(foot),1))
  const mean=float(GAP[0]+GAP[1]).mul(.5)
  const open=mix(mean.div(size.y).add(mean.div(size.x)),mix(share(half.y.sub(abs(from.y)).sub(gap.mul(.5)),wide.y).add(mean.div(size.x)),share(inside,dot(edge,wide).max(.001)),single),rows).toVar()

  // Every stone has its own colour. Where many fall into one pixel their mean is left.
  const reddish=smoothstep(-.12,.12,mixed.x.sub(red)).oneMinus(),yellow=step(.91,fract(lot.x.mul(7.3))).mul(smoothstep(.8,1.2,max(fit.x,fit.y)).oneMinus())
  const kind=mix(mix(vec3(...GREY),vec3(...RED),reddish),vec3(...YELLOW),yellow).mul(more.x.sub(.5).mul(.5).add(1))
  const far=mix(vec3(...GREY),vec3(...RED),red)
  const hue=mix(far,kind,smoothstep(0,1.6,blur).oneMinus()).toVar(),stone=hue.toVar()
  // Streets were laid again in places, so far off patches differ as much as stones do close by.
  stone.mulAssign(mixed.y.sub(.5).mul(max(fit.x,fit.y).mul(.4).min(.8).add(1)).mul(.55).add(1).mul(patina.sub(.5).mul(.3).add(speck.sub(.5).mul(.22)).add(1)))
  // Quartz, feldspar and black mica.
  // Neither they nor the dirt may leave a street lighter once they are too small to see, or it would turn pale along a line.
  stone.mulAssign(smoothstep(.003,.02,max(foot.x,foot.y)).mul(-.07).add(1))
  stone.mulAssign(crystals.x.sub(.5).mul(.5).add(clouds.x.sub(.5).mul(.46)).add(1).mul(smoothstep(.1,.24,crystals.y).mul(.4).add(.6)))
  // Dirt climbs over the rim of a stone, and the middle is trodden clean.
  stone.mulAssign(mix(.9,smoothstep(-.002,.026,inside).mul(.42).add(.58),single))
  const dirty=smoothstep(.3,.72,patina.mul(.55).add(speck.mul(.3)).add(track.mul(.2))).toVar()
  const fill=mix(vec3(...SAND),vec3(...DIRT),dirty.mul(.7).add(.1)).mul(crystals.z.mul(.7).add(.65)).toVar()

  // Tyres polish the tops and sweep the sand off them.
  const {mark,close}=tyrePaths(p,x,y),rolled=mix(.3,smoothstep(.06,.6,mark),close).mul(snow.oneMinus()).toVar()
  stone.assign(mix(stone,mix(vec3(dot(stone,vec3(.3,.59,.11))),stone,.76).mul(1.16),rolled))
  const worn=mix(DRIVEN,1,small).toVar(),colour=mix(stone,fill,open).mul(worn).toVar(),height=mix(lot.z.sub(.5).mul(.12).mul(single).add(.62).add(rough.y.sub(.5).mul(.06)),.3,open).toVar()

  // What falls off wheels and brakes lies along a rail: bitumen right beside it, then rust.
  const loose=speck.sub(.5).mul(.7).add(clouds.z.sub(.5).mul(.4)).toVar(),reach=foot.x.max(.004)
  const rust=smoothstep(.07,.34,rail.add(loose.mul(.12))).oneMinus().mul(.62).toVar(),sand=smoothstep(.12,.44,off).oneMinus().mul(track).mul(loose.add(.42).clamp(0,.6)).toVar()
  colour.assign(mix(colour,vec3(.111,.087,.06).mul(worn).mul(crystals.z.mul(.5).add(.75)),sand))
  colour.assign(mix(colour,RUST.mul(crystals.z.mul(.6).add(.7)),rust))
  const seal=float(.096).add(rough.z.sub(.5).mul(.026)).sub(rail).div(reach).add(.5).clamp(0,1).toVar()
  colour.assign(mix(colour,mix(BITUMEN,RUST,clouds.w.mul(.35)).mul(crystals.x.mul(.6).add(.7)),seal.mul(.94)))
  height.assign(mix(height,.42,seal))

  // A flat top leans a hair to one side, and falls off over the last centimetre.
  const shoulder=smoothstep(-.001,wide.x.max(wide.y).add(.018),inside).oneMinus().mul(open.mul(.7).oneMinus()),tilt=more.yz.sub(.5).mul(.12).add(rough.yz.sub(.5).mul(.1))
  const slope=sign(from).mul(edge).mul(shoulder).mul(.27).add(tilt.mul(open.oneMinus())).mul(single).mul(seal.oneMinus()).mul(water.mul(snow.oneMinus()).mul(.45).oneMinus()).toVar()
  const lean=run.mul(slope.x).add(rise.mul(slope.y))
  return {colour,height,lean,joint:max(open,seal.mul(.6)).toVar(),tone:lot.y.mul(.6).add(more.x.mul(.4)).toVar(),polish:rolled.mul(open.oneMinus()).toVar(),even:mix(vec3(1),far.div(hue.mul(mixed.y.sub(.5).mul(.55).add(1))),max(open,seal).oneMinus()).clamp(.4,2.2).toVar()}
}

/** Slabs of a pavement: which one lies here, the size it has, and what became of it. Some were lifted for a cable and lie there new and pale,
 * and where nobody brought new ones there is asphalt. */
export function slabFate(cell:V2){
  const lot=lotOf(cell.add(vec2(13,71))),field=lotOf(floor(floor(cell).div(vec2(5,4))).add(vec2(5,201)))
  const lifted=step(.955,field.x),fresh=max(step(.965,lot.x),step(.93,field.y).mul(step(.35,lot.y)))
  return {asphalt:lifted,tint:mix(mix(vec3(1.05,1,.9),vec3(.97,1,1.02),lot.z).mul(lot.w.mul(.36).add(.8)),vec3(1.42,1.46,1.5),fresh.mul(lifted.oneMinus()))}
}
