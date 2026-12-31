import type {Node} from 'three/webgpu'
import {Break,If,Loop,clamp,float,floor,fract,max,min,mix,select,sin,smoothstep,step,texture,vec2,vec3} from 'three/tsl'
import {grit} from '../../render/grit.js'

type F=Node<'float'>
type V3=Node<'vec3'>
export type Row=readonly [r:number,g:number,b:number]
// Birch, lime, maple, oak, cherry and rowan, willow, pine, spruce, as `kindOf` counts them.
const RIDGE:readonly Row[]=[[.6,.58,.54],[.118,.108,.09],[.078,.070,.057],[.062,.055,.044],[.066,.043,.034],[.074,.065,.047],[.078,.053,.039],[.074,.055,.044]]
const GROOVE:readonly Row[]=[[.05,.043,.04],[.014,.012,.01],[.022,.019,.015],[.01,.0085,.007],[.026,.017,.013],[.016,.014,.01],[.016,.011,.009],[.026,.019,.016]]
/** Cells of noise to the metre, around and along the trunk, and how deep the furrows are in millimetres. */
const GRAIN:readonly Row[]=[[33,13,15],[52,5,11],[46,6,10],[24,3.5,22],[9,64,3],[23,3.5,19],[21,5.5,16],[38,24,7]]
/** Cracks to the metre around the trunk, breaks to the metre along it, and how much those show. */
const CRACKS:readonly Row[]=[[16,1,0],[25,5.2,.72],[21,4.6,.7],[15,6.5,.7],[12,1,0],[13,3,.35],[12,1,0],[12,1,0]]
/** The row of a table for a kind that only the graphics card knows. */
export const byKind=(table:readonly Row[],kind:F)=>table.slice(1).reduce<V3>((all,c,i)=>mix(all,vec3(...c),step(i+.5,kind)) as V3,vec3(...table[0]))
type V2=Node<'vec2'>

export interface Place {
  kind:F
  /** Metres around the trunk, metres along it, and metres above the ground. */
  round:F;along:F;high:F
  /** How far `round` and `along` move from one pixel to the next. Take them before any branch. */
  right:V2;down:V2
  /** The height as a share of that of the tree, and the radius in metres. */
  share:F;radius:F
  /** How far the bark looks north, up to 1. */
  north:F
}
/** Bark by its kind: its colour, and how high it stands in metres. Moss and algae grow where the sun never comes, lichen where it does. */
type Lie=Pick<Place,'kind'|'round'|'along'|'right'|'down'>
const reader=({round,along,right,down}:Omit<Lie,'kind'>)=>
  /** `across` and `up` say how many cells there are to a metre around and along the trunk. */
  (across:F|number,up:F|number,aside:F|number=0,above:F|number=0)=>{
    const cells=vec2(across,up).div(256)
    return texture(grit,vec2(round,along).mul(cells).add(vec2(aside,above).div(256))).grad(right.mul(cells),down.mul(cells)) as unknown as Node<'vec4'>
  }
/** Dark lines where a stretched noise passes its middle: they run up the trunk, part and join again. */
function furrows(lie:Lie){
  const noise=reader(lie),cells=byKind(GRAIN,lie.kind).toVar(),slow=noise(5,3.1).toVar()
  const net=noise(cells.x,cells.y,slow.g.sub(.5).mul(1.5),slow.b.mul(2)).toVar()
  // Old bark splits along the trunk. Two sets of cracks lean across each other, so that they fork and leave long pointed plates: fine and flat on a
  // lime, long and deep on an oak and a willow. Only cherry, which peels around the trunk, and spruce, which sheds scales, have none. Without them
  // the stretched noise closes into eyes, and a lime looks like carved wood.
  const upright=step(3.5,lie.kind).mul(step(lie.kind,4.5)).add(step(6.5,lie.kind)).oneMinus().toVar(),many=byKind(CRACKS,lie.kind).x.toVar()
  const sway=mix(noise(3.5,4.6,31,7),noise(4.2,1.7,31,7).mul(1.5),step(.5,lie.kind)).toVar(),jag=noise(26,34,5,61).toVar(),bend=jag.b.sub(.5).mul(.2)
  const line=(at:F)=>fract(at).sub(.5).abs().mul(2),one=line(lie.round.mul(many).add(sway.r.mul(2.3)).add(bend)),two=line(lie.round.mul(many).mul(.82).sub(sway.g.mul(2.5)).add(bend))
  // Some of them heal and end in a point.
  const thin=line(lie.round.mul(many).mul(2.3).add(sway.b.mul(3.1)).add(jag.g.sub(.5).mul(.5))).mul(1.5).add(smoothstep(.35,.65,jag.a).mul(.3)).add(.13)
  const crack=min(min(one.add(smoothstep(.55,.85,slow.b).mul(.3)),two.add(smoothstep(.4,.75,slow.a).mul(.42))),thin).toVar()
  // Weather breaks the ridges of the broad-leaved ones across, each at a height of its own.
  const ridge=floor(lie.round.mul(many).add(sway.r.mul(2.3)).add(bend)),breaks=line(lie.along.mul(byKind(CRACKS,lie.kind).y).add(ridge.mul(.37)).add(jag.r.mul(.5))).mul(2.2).add(smoothstep(.35,.6,jag.a).oneMinus().mul(.6)).add(.12)
  crack.assign(min(crack,mix(1,breaks,byKind(CRACKS,lie.kind).z)))
  const wide=lie.right.x.abs().add(lie.down.x.abs()).mul(many).toVar(),plates=mix(smoothstep(.04,.46,crack.add(jag.r.sub(.5).mul(.16))),.74,smoothstep(.3,.8,wide))
  return {slow,net,furrow:mix(smoothstep(.02,.34,min(net.r.sub(.5).abs().mul(2),net.g.sub(.5).abs().mul(2.7).add(.12))),plates,upright).toVar()}
}
/** How deep the furrows of a kind are at most, in metres. Of a birch only the foot has any. */
export const deepest=(kind:F,high:F)=>byKind(GRAIN,kind).z.mul(.001).mul(mix(smoothstep(1.4,.4,high),1,step(.5,kind)))
const LOOKS=7,LIGHTS=4
/** Looks into the furrows. `eye` and `sun` say how far one moves around and along the trunk for each metre that one comes out of the bark on
 * the way there. Returns the place that one sees, and how much of the sun gets down to it. */
export function relieved(lie:Lie,deep:F,eye:V2,sun:V2){
  const place=vec2(lie.round,lie.along).toVar(),down=(at:V2)=>furrows({...lie,round:at.x,along:at.y}).furrow.oneMinus()
  const at=float(0).toVar(),before=float(0).toVar(),bottom=float(0).toVar(),lit=float(1).toVar()
  Loop(LOOKS,({i})=>{
    at.assign(float(i).add(1).div(LOOKS))
    const here=down(place.sub(eye.mul(deep.mul(at)))).toVar()
    If(here.lessThanEqual(at),()=>{
      const over=at.sub(here),under=bottom.sub(before)
      at.assign(mix(before,at,clamp(under.div(max(over.add(under),.001)),0,1)))
      Break()
    })
    before.assign(at)
    bottom.assign(here)
  })
  place.subAssign(eye.mul(deep.mul(at)))
  Loop(LIGHTS,({i})=>{
    const up=at.mul(float(i).add(.7).div(LIGHTS)).toVar()
    lit.assign(min(lit,smoothstep(.02,.3,at.sub(up).sub(down(place.add(sun.mul(deep.mul(up)))))).oneMinus()))
  })
  return {place,lit}
}
export function bark({kind,round,along,high,right,down,share,radius,north}:Place){
  const lie={kind,round,along,right,down},noise=reader(lie)
  const is=(k:number)=>step(k-.5,kind).mul(step(kind,k+.5))
  const {slow,net,furrow}=furrows(lie),fine=noise(170,150).toVar(),fibre=noise(210,31).toVar(),chip=noise(58,27,13,40).toVar()
  // Ridges are fibrous and chipped. With smooth ones a trunk in low sun looks like poured wax.
  const worn=step(.5,kind).mul(furrow).toVar(),height=furrow.mul(.82).add(fine.r.mul(.18)).add(worn.mul(fibre.g.sub(.5).mul(.42).add(smoothstep(.52,.72,chip.r).mul(-.4)))).clamp(0,1.1).toVar(),colour=mix(byKind(GROOVE,kind),byKind(RIDGE,kind),height.mul(slow.r.mul(.5).add(.72))).toVar()

  // The skin of a birch is white and smooth, and all that is on it lies across: thin dark pores, grey bands, and strips of paper that peel.
  // A dark arch stays where a bough was. The foot is black and rough, and on a thick trunk black diamonds break the white far above it.
  const birch=is(0).toVar(),band=noise(2.4,21).toVar(),pores=noise(14,210).toVar(),small=noise(41,430).toVar(),paper=noise(2.7,9.5).a.mul(.72).add(noise(8,29).b.mul(.28)).toVar()
  const at=vec2(round.mul(2.9),along.mul(2.1)).toVar(),cell=floor(at),lot=(texture(grit,cell.mul(vec2(37,53)).add(.5).div(256)).level(float(0)) as unknown as Node<'vec4'>).toVar(),off=fract(at).sub(.5).sub(lot.rg.sub(.5).mul(.4)).toVar()
  const arch=smoothstep(.02,.1,float(.15).sub(off.y.add(off.x.abs().mul(1.1)).abs()).sub(off.x.abs().mul(.26)).add(fine.g.sub(.5).mul(.09))).mul(step(.58,lot.b))
  const black=smoothstep(.6,.7,noise(6.5,2.3).g.add(smoothstep(4.2,.7,high).mul(.2)).add(net.r.sub(.5).mul(.3))).mul(smoothstep(4.4,2.6,high)).mul(smoothstep(.07,.13,radius))
  const old=smoothstep(.07,.24,radius),foot=smoothstep(mix(.04,.25,old),mix(.42,1.5,old),high.add(net.r.sub(.5).mul(mix(.35,1,old))).add(slow.a.sub(.5).mul(mix(.2,.6,old)))).mul(black.oneMinus()).toVar()
  const skin=vec3(.64,.62,.58).mul(slow.r.mul(.2).add(.87)).mul(fine.b.mul(.1).add(.93)).toVar()
  skin.mulAssign(mix(vec3(1),vec3(.7,.655,.62),smoothstep(.5,.8,band.g)))
  // Below the edge of a strip lies the young bark, which is the colour of skin, with the shade of the paper on it.
  const bared=smoothstep(.565,.575,paper).mul(smoothstep(.62,.655,paper).oneMinus()).toVar(),curl=smoothstep(.55,.563,paper).mul(smoothstep(.566,.58,paper).oneMinus())
  skin.assign(mix(skin,vec3(.52,.33,.215).mul(fine.r.mul(.3).add(.8)),bared.mul(.62)))
  skin.mulAssign(curl.mul(-.62).add(1))
  skin.mulAssign(smoothstep(.7,.8,pores.r.add(band.b.sub(.5).mul(.28))).mul(-.76).add(1))
  skin.mulAssign(smoothstep(.76,.86,small.g).mul(-.4).add(1))
  skin.assign(mix(skin,vec3(.045,.039,.035).mul(fine.r.add(.6)),arch))
  // Young wood in the crown is brown.
  skin.assign(mix(vec3(.11,.062,.045),skin,smoothstep(.018,.05,radius)))
  colour.assign(mix(colour,mix(colour.mul(vec3(.1,.092,.088)).mul(fine.g.mul(.8).add(.6)).add(vec3(.09,.088,.082).mul(smoothstep(.72,.9,fine.b.mul(.6).add(net.b.mul(.4))))),skin,foot),birch))
  const stands=mix(height.mul(byKind(GRAIN,kind).z).mul(.001),mix(height.mul(.015),arch.mul(.004).add(.008).sub(bared.mul(.0016)).add(small.r.mul(.0005)),foot),birch)

  // The upper half of a pine sheds its bark in thin orange flakes.
  const orange=is(6).mul(smoothstep(.24,.46,share.add(slow.g.sub(.5).mul(.16))))
  colour.assign(mix(colour,mix(vec3(.24,.095,.04),vec3(.47,.225,.095),fine.r.mul(.45).add(furrow.mul(.55))),orange))
  const gone=orange.mul(-.75).add(1)

  // Lichen in pale patches on old limes, maples and oaks, up to the first boughs.
  const spots=smoothstep(.56,.68,slow.b.mul(.55).add(noise(21,19).b.mul(.45))).mul(step(.5,kind)).mul(step(kind,3.5)).mul(smoothstep(.05,.12,radius))
  colour.assign(mix(colour,vec3(.25,.275,.205).mul(fine.g.mul(.5).add(.7)),spots.mul(height).mul(.34)))
  const damp=smoothstep(5.6,.3,high.add(slow.a.mul(1.6))).toVar(),moss=smoothstep(-.1,.75,north.add(slow.g.sub(.5).mul(.7))).mul(damp).mul(foot.mul(birch).mul(-.75).add(1))
  colour.assign(mix(colour,vec3(.036,.056,.013).mul(fine.b.mul(.7).add(.65)),moss.mul(.88)))
  // Rain splashes the foot, and it dries last.
  colour.mulAssign(smoothstep(.05,.7,high.add(slow.r.mul(.35))).mul(.42).add(.58))
  return {colour,height:stands.mul(gone).add(moss.mul(.003)),rough:height}
}

/** Above zero inside the outline of a leaf. `u` runs along it from its stalk to its tip, and `v` from -1 to 1 across its box. */
export function leafEdge(kind:F,u:F,v:F){
  const a=v.abs().toVar(),teeth=(n:number,deep:number)=>fract(u.mul(n)).sub(.5).abs().mul(deep)
  // A heart: the two sides reach back beside the stalk.
  const back=u.add(.1).max(0),heart=min(sin(back.div(1.12).clamp(0,1).pow(.66).mul(Math.PI)).max(0).pow(.8).mul(1.02).sub(teeth(17,.07)),1).sub(a).sub(smoothstep(.13,0,a).mul(smoothstep(.07,-.06,u)).mul(3))
  // A birch: a round foot, sides that run out into a long point, and small teeth on the large ones but none at the foot.
  const rise=u.div(.36).clamp(0,1).oneMinus(),fall=u.sub(.36).div(.64).clamp(0,1).oneMinus()
  const rhomb=rise.mul(rise).oneMinus().pow(.65).mul(fall.mul(fall.oneMinus().mul(.8).add(1)).pow(1.8)).mul(.98).sub(teeth(8,.16).add(teeth(24,.07)).mul(fall.mul(.7).add(.3)).mul(u.mul(2.5).clamp(0,1))).sub(a).mul(step(0,u)).max(select(u.lessThan(.06),float(.05).sub(a),-1))
  // Five lobes around the stalk, with a point each.
  const x=u.sub(.2),y=v.mul(.55),angle=y.abs().atan(x).toVar(),lobe=angle.div(.98).toVar(),near=floor(lobe.add(.5)),apart=lobe.sub(near).abs()
  const long=select(near.lessThan(.5),.8,select(near.lessThan(1.5),.66,.42)),palm=long.mul(float(1).sub(apart.mul(1.24)).add(fract(apart.mul(5)).mul(.07))).max(.17).sub(x.mul(x).add(y.mul(y)).sqrt())
  const lobed=sin(u.clamp(0,1).pow(1.25).mul(Math.PI)).max(0).pow(.7).mul(sin(u.mul(23)).mul(.2).add(.79)).sub(a)
  const oval=sin(u.clamp(0,1).pow(.85).mul(Math.PI)).max(0).pow(.75).sub(teeth(15,.1)).sub(a)
  const lance=sin(u.clamp(0,1).pow(.75).mul(Math.PI)).sub(a)
  return select(kind.lessThan(.5),rhomb,select(kind.lessThan(1.5),heart,select(kind.lessThan(2.5),palm,select(kind.lessThan(3.5),lobed,select(kind.lessThan(4.5),oval,lance)))))
}
/** 1 on the veins of a leaf. */
export function leafVein(kind:F,u:F,v:F){
  const a=v.abs(),side=fract(u.mul(6.5).sub(a.mul(2.3))).sub(.5).abs(),middle=smoothstep(.07,.025,a),ribs=smoothstep(.43,.49,side).mul(.7)
  const angle=v.mul(.55).abs().atan(u.sub(.02)).div(.62),palm=smoothstep(.1,.03,angle.sub(floor(angle.add(.5))).abs()).mul(.8)
  return middle.max(select(kind.sub(2).abs().lessThan(.5),palm,ribs))
}
