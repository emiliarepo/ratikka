import type {Node} from 'three/webgpu'
import {float,floor,fract,min,mix,select,sin,smoothstep,step,texture,vec2,vec3} from 'three/tsl'
import {grit} from '../../render/grit.js'

type F=Node<'float'>
type V3=Node<'vec3'>
export type Row=readonly [r:number,g:number,b:number]
// Birch, lime, maple, oak, cherry and rowan, willow, pine, spruce, as `kindOf` counts them.
const RIDGE:readonly Row[]=[[.6,.58,.54],[.066,.059,.048],[.078,.070,.057],[.062,.055,.044],[.066,.043,.034],[.074,.065,.047],[.078,.053,.039],[.074,.055,.044]]
const GROOVE:readonly Row[]=[[.05,.043,.04],[.014,.012,.01],[.022,.019,.015],[.01,.0085,.007],[.026,.017,.013],[.016,.014,.01],[.016,.011,.009],[.026,.019,.016]]
/** Cells of noise to the metre, around and along the trunk, and how deep the furrows are in millimetres. */
const GRAIN:readonly Row[]=[[17,9,9],[34,4.5,15],[46,6,10],[24,3.5,22],[9,64,3],[23,3.5,19],[13,7,16],[38,24,7]]
/** The row of a table for a kind that only the graphics card knows. */
export const byKind=(table:readonly Row[],kind:F)=>table.slice(1).reduce<V3>((all,c,i)=>mix(all,vec3(...c),step(i+.5,kind)) as V3,vec3(...table[0]))
const noise=(x:F,y:F)=>texture(grit,vec2(x,y).div(256)) as unknown as Node<'vec4'>

export interface Place {
  kind:F
  /** Metres around the trunk from its seam, where the two halves meet as in a mirror, metres along it, and metres above the ground. */
  round:F;along:F;high:F
  /** The height as a share of that of the tree, and the radius in metres. */
  share:F;radius:F
  /** How far the bark looks north, up to 1. */
  north:F
}
/** Bark by its kind: its colour, and how high it stands in metres. Moss and algae grow where the sun never comes, lichen where it does. */
export function bark({kind,round,along,high,share,radius,north}:Place){
  const is=(k:number)=>step(k-.5,kind).mul(step(kind,k+.5))
  const cells=byKind(GRAIN,kind).toVar(),slow=noise(round.mul(5),along.mul(3.1)).toVar(),fine=noise(round.mul(170),along.mul(150)).toVar()
  // Dark lines where a stretched noise passes its middle: they run up the trunk, part and join again.
  const warp=slow.g.sub(.5).mul(1.5),net=noise(round.mul(cells.x).add(warp),along.mul(cells.y).add(slow.b.mul(2))).toVar()
  const furrow=smoothstep(.02,.34,min(net.r.sub(.5).abs().mul(2),net.g.sub(.5).abs().mul(2.7).add(.12))).toVar()
  const height=furrow.mul(.82).add(fine.r.mul(.18)).toVar(),colour=mix(byKind(GROOVE,kind),byKind(RIDGE,kind),height.mul(slow.r.mul(.5).add(.72))).toVar()

  // The skin of a birch is white and smooth, with short dashes across it. A dark arch stays where a bough was, and the foot is black and rough.
  const birch=is(0).toVar(),dash=noise(round.mul(24),along.mul(150)).toVar()
  const at=vec2(round.mul(2.1),along.mul(1.7)).toVar(),cell=floor(at),lot=noise(cell.x.mul(37).add(.5),cell.y.mul(53).add(.5)).toVar(),off=fract(at).sub(.5).sub(lot.rg.sub(.5).mul(.4)).toVar()
  const arch=smoothstep(.02,.1,float(.15).sub(off.y.add(off.x.abs().mul(1.35)).abs()).sub(off.x.abs().mul(.22)).add(fine.g.sub(.5).mul(.05))).mul(step(.42,lot.b))
  const foot=smoothstep(.25,1.5,high.add(net.r.sub(.5).mul(1.1)).add(slow.a.sub(.5).mul(.5))).toVar()
  const skin=vec3(.64,.62,.58).mul(slow.r.mul(.22).add(.86)).mul(fine.b.mul(.1).add(.93)).toVar()
  skin.mulAssign(smoothstep(.78,.86,dash.r).mul(smoothstep(.3,.6,dash.g)).mul(-.72).add(1))
  skin.assign(mix(skin,vec3(.045,.039,.035).mul(fine.r.add(.6)),arch))
  // Young wood in the crown is brown.
  skin.assign(mix(vec3(.11,.062,.045),skin,smoothstep(.018,.05,radius)))
  colour.assign(mix(colour,mix(colour.mul(vec3(.22,.2,.2)),skin,foot),birch))
  const stands=mix(height.mul(byKind(GRAIN,kind).z).mul(.001),mix(height.mul(.012),arch.mul(.004).add(.008),foot),birch)

  // The upper half of a pine sheds its bark in thin orange flakes.
  const orange=is(6).mul(smoothstep(.24,.46,share.add(slow.g.sub(.5).mul(.16))))
  colour.assign(mix(colour,mix(vec3(.24,.095,.04),vec3(.47,.225,.095),fine.r.mul(.45).add(furrow.mul(.55))),orange))
  const gone=orange.mul(-.75).add(1)

  // Lichen in pale patches on old limes, maples and oaks, up to the first boughs.
  const spots=smoothstep(.56,.68,slow.b.mul(.55).add(noise(round.mul(21),along.mul(19)).b.mul(.45))).mul(step(.5,kind)).mul(step(kind,3.5)).mul(smoothstep(.05,.12,radius))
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
  const back=u.add(.1).max(0),heart=min(sin(back.div(1.12).clamp(0,1).pow(.66).mul(Math.PI)).pow(.8).mul(1.02).sub(teeth(17,.07)),1).sub(a).sub(smoothstep(.13,0,a).mul(smoothstep(.07,-.06,u)).mul(3))
  const rhomb=min(u.add(.02).mul(3.4),u.oneMinus().mul(1.42)).min(.97).sub(teeth(13,.13)).sub(a).mul(step(0,u))
  // Five lobes around the stalk, with a point each.
  const x=u.sub(.2),y=v.mul(.55),angle=y.abs().atan(x).toVar(),lobe=angle.div(.98).toVar(),near=floor(lobe.add(.5)),apart=lobe.sub(near).abs()
  const long=select(near.lessThan(.5),.8,select(near.lessThan(1.5),.66,.42)),palm=long.mul(float(1).sub(apart.mul(1.24)).add(fract(apart.mul(5)).mul(.07))).max(.17).sub(x.mul(x).add(y.mul(y)).sqrt())
  const lobed=sin(u.clamp(0,1).pow(1.25).mul(Math.PI)).pow(.7).mul(sin(u.mul(23)).mul(.2).add(.79)).sub(a)
  const oval=sin(u.clamp(0,1).pow(.85).mul(Math.PI)).pow(.75).sub(teeth(15,.1)).sub(a)
  const lance=sin(u.clamp(0,1).pow(.75).mul(Math.PI)).sub(a)
  return select(kind.lessThan(.5),rhomb,select(kind.lessThan(1.5),heart,select(kind.lessThan(2.5),palm,select(kind.lessThan(3.5),lobed,select(kind.lessThan(4.5),oval,lance)))))
}
/** 1 on the veins of a leaf. */
export function leafVein(kind:F,u:F,v:F){
  const a=v.abs(),side=fract(u.mul(6.5).sub(a.mul(2.3))).sub(.5).abs(),middle=smoothstep(.07,.025,a),ribs=smoothstep(.43,.49,side).mul(.7)
  const angle=v.mul(.55).abs().atan(u.sub(.02)).div(.62),palm=smoothstep(.1,.03,angle.sub(floor(angle.add(.5))).abs()).mul(.8)
  return middle.max(select(kind.sub(2).abs().lessThan(.5),palm,ribs))
}
