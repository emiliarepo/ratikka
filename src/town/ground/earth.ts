import type {Node} from 'three/webgpu'
import {abs,cos,dot,float,floor,fract,length,max,min,mix,sin,smoothstep,step,vec2,vec3} from 'three/tsl'
import {trodden} from '../../render/wear.js'
import {surfaceId,type Tile} from './spatial.js'

// Bare earth on Ultra: where feet wore the grass away, on the ways up a bank, and along the edges of a lawn. Close by it is no colour but
// sand, grit, stones, twigs and the prints of shoes.

type F=Node<'float'>
type V2=Node<'vec2'>
const one=float(1)

export interface Soil {
  p:V2;/** Metres that a pixel covers. */footprint:F;/** Which way the sun stands, level with the ground. */sun:V2
  /** The noise of the ground at so many texels to a metre, and four lots for the square that a point lies in. */
  grown:(p:V2,scale:number,shift?:number)=>F;lot:(cell:V2)=>Node<'vec4'>
  /** 1 where a bank is worn: larger stones and roots come out there, and no print stays. */
  slid:F
}

/** Stones of one size. `share` of the squares hold one. */
export function stones({p,footprint,sun,lot}:Omit<Soil,'slid'>,scale:number,share:F|number){
  const cell=p.mul(scale).toVar(),own=lot(cell).toVar(),at=fract(cell).sub(.5).add(own.xy.sub(.5).mul(.36)).toVar()
  const shaped=(q:V2)=>{const x=q.x.add(q.y.mul(own.z.sub(.5))).toVar(),y=q.y.mul(own.y.mul(.7).add(.95)).toVar();return max(length(vec2(x,y)),abs(x.add(y.mul(.54))).mul(1.06))}
  const radius=own.x.mul(own.x).mul(.2).add(.08),aa=footprint.mul(scale*.6).max(.012).toVar(),there=step(one.sub(share),own.w).mul(one.sub(smoothstep(.22,.5,footprint.mul(scale)))).toVar()
  const body=one.sub(smoothstep(radius.sub(aa),radius.add(aa),shaped(at))).mul(there).toVar(),shade=one.sub(smoothstep(radius.sub(aa),radius.add(aa).add(.07),shaped(at.add(sun.mul(.09))))).mul(there)
  const grey=mix(vec3(.24,.225,.205),vec3(.31,.235,.195),step(.66,own.z)).mul(own.y.mul(.8).add(.55))
  return {body,shade:shade.mul(one.sub(body)),colour:grey.mul(dot(at,sun).mul(1.5).add(1)),lean:at.mul(1.9).mul(body)}
}
/** Twigs as long as a finger, bent a little. */
function twigs({p,footprint,sun,lot}:Soil){
  const cell=p.mul(3.1).toVar(),own=lot(cell.add(57)).toVar(),turn=own.x.mul(6.283),way=vec2(cos(turn),sin(turn)).toVar(),at=fract(cell).sub(.5).add(own.yz.sub(.5).mul(.4)).div(3.1).toVar()
  const along=dot(at,way).toVar(),half=own.y.mul(.035).add(.022),wide=own.z.mul(.0014).add(.0011).toVar(),soft=footprint.mul(.7).max(.0007).toVar()
  const line=(aside:F)=>smoothstep(wide.add(soft),wide.sub(soft).max(0),abs(aside)).mul(min(1,wide.div(soft))).mul(smoothstep(half,half.sub(.006),abs(along)))
  const off=dot(at,vec2(way.y.negate(),way.x)).add(sin(along.mul(own.w.mul(60).add(30))).mul(.0035)).toVar(),there=step(.58,own.w).mul(one.sub(smoothstep(.004,.012,footprint)))
  const body=line(off).mul(there).toVar()
  return {body,shade:line(off.add(dot(sun,vec2(way.y.negate(),way.x)).mul(.005))).mul(there).mul(one.sub(body)),colour:mix(vec3(.085,.056,.036),vec3(.25,.2,.145),step(.7,own.y))}
}
/** How high the ground stands around the prints of shoes, in thumbs. */
function prints({lot,footprint}:Soil,p:V2,way:readonly [x:number,z:number],pitch:number){
  const along=dot(p,vec2(...way)).toVar(),side=dot(p,vec2(way[1],-way[0])).add(sin(along.mul(.31)).mul(.3)).toVar(),lane=floor(side.div(pitch)).toVar()
  const walk=along.div(.68).add(lane.mul(.61)).toVar(),stride=floor(walk).toVar(),foot=fract(stride.mul(.5)).mul(4).sub(1).toVar(),own=lot(vec2(lane,stride)).toVar()
  const v=fract(walk).sub(.5).mul(.68).add(own.x.sub(.5).mul(.09)).toVar(),u=side.sub(lane.add(.5).mul(pitch)).sub(foot.mul(v.mul(.1).add(.09))).add(own.y.sub(.5).mul(.06)).toVar()
  const sole=min(length(vec2(u,v.sub(.05).mul(.55))).sub(.047),min(length(vec2(u,v.add(.1).mul(.82))).sub(.036),length(vec2(u.sub(foot.mul(.008)),v.mul(.42))).sub(.027))).toVar()
  const soft=footprint.add(.005),cut=smoothstep(soft,soft.negate(),sole),ridge=sin(v.mul(420)).mul(.18).mul(one.sub(smoothstep(.002,.006,footprint)))
  return smoothstep(.02,0,abs(sole.sub(.012))).mul(.22).sub(cut.mul(ridge.add(1))).mul(smoothstep(.35,.7,own.z))
}
/** Bare earth close by: its colour and how its surface leans. */
export function bareEarth(soil:Soil){
  const {p,footprint,grown,sun,slid}=soil,fine=one.sub(smoothstep(.003,.012,footprint)).toVar()
  const loose=smoothstep(.36,.64,grown(p,.9).mul(.45).add(grown(p,3.3).mul(.35)).add(grown(p,11).mul(.2))).toVar()
  const colour=mix(vec3(.112,.084,.056),vec3(.235,.187,.128),loose).mul(mix(vec3(1),vec3(.8,.72,.64),slid)).toVar(),lean=vec2(0).toVar()
  // Grains of sand, some of them quartz and some dark.
  const sand=grown(p,230).toVar(),sharp=grown(p,470,.37).toVar()
  colour.mulAssign(sand.sub(.5).mul(.62).add(sharp.sub(.5).mul(.7)).mul(fine).add(1))
  colour.addAssign(vec3(.15,.14,.12).mul(smoothstep(.72,.92,sharp)).mul(fine).mul(loose.mul(.7).add(.3)))
  // Shoes press it down. Loose sand keeps their prints.
  const press=(q:V2)=>prints(soil,q,[.8,.6],1.3).add(prints(soil,q,[.28,-.96],2.1)),here=press(p).toVar()
  const seen=one.sub(smoothstep(.006,.022,footprint)).mul(one.sub(slid)).mul(loose.mul(.6).add(.4)).toVar()
  colour.mulAssign(press(p.add(sun.mul(.012))).sub(here).mul(-.55).add(here.min(0).mul(.16)).mul(seen).add(1).clamp(.45,1.5))
  // Fewer stones lie where the sand is deep.
  for(const [scale,share] of [[58,.42],[25,.2],[11,.1],[4.6,0]] as const){
    if(!share){
      const big=stones(soil,scale,slid.mul(.4))
      colour.mulAssign(big.shade.mul(-.6).add(1))
      colour.assign(mix(colour,big.colour,big.body))
      lean.assign(mix(lean,big.lean,big.body))
      continue
    }
    const row=stones(soil,scale,loose.oneMinus().mul(share).add(share*.35).add(slid.mul(share*.6)))
    colour.mulAssign(row.shade.mul(-.5).add(1))
    colour.assign(mix(colour,row.colour,row.body.mul(.94)))
    lean.assign(mix(lean,row.lean,row.body))
  }
  const wood=twigs(soil)
  colour.mulAssign(wood.shade.mul(-.5).add(1))
  colour.assign(mix(colour,wood.colour,wood.body))
  // Where a bank is worn the roots of the grass and of the trees above it hang out.
  const run=grown(p,1.9).add(grown(p,6.1).mul(.34)).sub(.67).toVar(),wide=footprint.mul(.8).add(.004).toVar()
  const root=smoothstep(wide.add(.007),.004,abs(run)).mul(smoothstep(.4,.6,grown(p,.8))).add(smoothstep(wide.add(.003),.001,abs(run.add(grown(p,4.3).sub(.5).mul(.5)))).mul(.7)).min(1).mul(slid).mul(one.sub(smoothstep(.012,.04,footprint))).toVar()
  colour.mulAssign(smoothstep(.05,.0,abs(run.add(.012))).mul(slid).mul(-.3).add(1))
  colour.assign(mix(colour,vec3(.2,.142,.092).mul(sand.mul(.6).add(.7)),root))
  return {colour,lean}
}

const GREEN=new Set([0,1,2,3,5,9,14,15])
/** What rain finds at a place: 1 is paving, where water can stand, 0 is ground that drinks it, and .5 is trodden earth with a few puddles. */
export function holds(tile:Pick<Tile,'ground'|'dim'|'factor'|'x'|'z'>,x:number,z:number){
  const id=surfaceId(tile,x,z)
  if(!GREEN.has(id))return 1
  if(id===5)return .5
  return id<2&&trodden((x,z)=>surfaceId(tile,x,z),x,z)>.62?.5:0
}
