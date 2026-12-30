import type {Object3D} from 'three'
import {Fn,abs,cos,dot,exp,float,floor,fract,length,max,mix,normalLocal,select,sign,sin,smoothstep,step,uniform,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {grain,speck} from '../../render/gpu/grain.js'
import {number} from '../../render/gpu/nodes.js'
import {lying,surfaceWater} from '../../render/materials.js'
import {inCar,pixel,scratches} from './wear.js'

/* What ten years of riders leave in a saloon. Only Ultra shows it. Each trace is rare and none repeats along a car. */

type F=Node<'float'>
type V3=Node<'vec3'>
const one=float(1),p=inCar
/** How much sand the shoes of spring carry in, from 0 to 1. */
export const sandy=number(0)
/** How far the panes of the player's tram lean at this moment, in radians, as its machines shake them. */
export const tremor=number(0)

const lot=(n:number)=>Math.abs(Math.sin(n*12.9898)*43758.5453)%1
/** Tell the bodies of a vehicle apart, so that no two are worn alike. */
export function namesake(sections:readonly {group:Object3D}[],number:number){
  for(const [i,{group}] of sections.entries())group.userData.whose=Math.round(lot(number*5.3+i)*512)
}
/** The lot of this body, from 0 to 512. */
export const whose=uniform(0,'float').onObjectUpdate(({object})=>{
  for(let o:Object3D|null|undefined=object;o;o=o.parent)if(typeof o.userData.whose==='number')return o.userData.whose
  return 0
})
const grey=(c:V3)=>dot(c,vec3(.2126,.7152,.0722))
const wall=vec2(p.x.add(p.z),p.y),near=one.sub(smoothstep(.0008,.0032,pixel))

/** Steel that hands and buckles have met. `shine` is what it mirrors: scratches light up where that is bright, and a film of grease
 * spreads it where hands hold on, which is about `floor` metres and 1.3 more. */
export const handled=(shine:V3,floor:F)=>Fn(()=>{
  const seen=shine.toVar(),bright=grey(seen).toVar(),y=p.y.sub(floor)
  const held=smoothstep(.55,.95,y).mul(one.sub(smoothstep(1.35,1.75,y)))
  const film=smoothstep(.42,.8,grain(wall.mul(vec2(17,11)).add(whose))).mul(held.mul(.75).add(.12)).mul(grain(wall.mul(vec2(310,46))).mul(.5).add(.6))
  seen.assign(mix(seen,vec3(bright.mul(.72).add(.015)),film.mul(.5)))
  const cuts=scratches(.043,2.7,.0003,.62).add(scratches(.019,9.1,.0002,.5).mul(.6)).mul(near)
  return seen.add(vec3(cuts.mul(bright).mul(smoothstep(.12,.7,bright)).mul(.55)))
})()

/** The grey rim that fingers leave on yellow plastic, as a share of its colour. */
export const fingered=(ink:V3)=>{
  const yellow=step(.35,ink.r).mul(step(ink.b.mul(3),ink.r))
  return one.sub(yellow.mul(smoothstep(.35,.85,grain(wall.mul(vec2(61,43)).add(whose)))).mul(.2))
}
/** Hands feel for the button beside a door and miss it. `door` is how far away its middle is. */
export const grease=(door:F,floor:F)=>{
  const y=p.y.sub(floor).sub(.8),post=smoothstep(.98,1.03,abs(p.x)).mul(one.sub(smoothstep(.95,1.2,door)))
  return post.mul(exp(y.mul(y).mul(-22))).mul(smoothstep(.2,.75,grain(wall.mul(vec2(23,19)).add(whose))))
}

/** A cover that has been sat on: X is its shade, Y its shine and Z how pale it has gone. */
export const satOn=()=>Fn(()=>{
  // Two places on each side of the aisle, and one row every 80 cm.
  const seat=vec2(floor(p.z.add(.4).div(.806)),sign(p.x).mul(2).add(step(.72,abs(p.x)))).add(vec2(whose,17)),own=speck(seat).toVar()
  const old=smoothstep(.86,.9,own),n=vec3(normalLocal),patch=grain(vec2(p.x.mul(9),p.y.add(p.z).mul(7)).add(seat)).toVar()
  // Coats rub the front of a cushion and the shoulders of a back.
  const rubbed=smoothstep(.25,.6,abs(n.y)).mul(one.sub(smoothstep(.75,.97,abs(n.y)))).mul(patch.mul(.7).add(.3))
  const cracks=one.sub(smoothstep(.0,.05,abs(grain(vec2(p.x,p.y.add(p.z)).mul(vec2(74,51))).sub(.5)))).mul(one.sub(smoothstep(.001,.0045,pixel)))
  const sat=smoothstep(.35,.7,patch).mul(old).toVar()
  return vec3(one.add(rubbed.mul(.1)).sub(sat.mul(cracks.mul(.3).add(.07))),one.sub(rubbed.mul(.45)).add(sat.mul(.5)),rubbed.mul(.3).add(sat.mul(.42)))
})()

/** The wet soles of whoever came in from the rain, 1 in a print. They walk along the aisle, and turn on the way out of a door. */
const prints=(door:F,wet:F)=>Fn(()=>{
  const at=p.xz.div(vec2(.23,.36)).add(whose).toVar(),cell=floor(at).toVar(),own=speck(cell).toVar(),lot=speck(cell.add(57)).toVar()
  const turn=lot.sub(.5).mul(1.1).add(one.sub(smoothstep(.5,.9,door)).mul(1.4)).toVar(),c=cos(turn).toVar(),s=sin(turn).toVar()
  const from=fract(at).sub(.5).mul(vec2(.23,.36)).sub(vec2(lot.sub(.5).mul(.05),own.sub(.5).mul(.07))).toVar()
  const u=from.x.mul(c).sub(from.y.mul(s)).toVar(),v=from.x.mul(s).add(from.y.mul(c)).toVar()
  const oval=(middle:number,wide:number,long:number)=>one.sub(smoothstep(.93,1.02,length(vec2(u.div(wide),v.sub(middle).div(long)))))
  const sole=max(oval(-.045,.043,.078),oval(.083,.033,.04)),dried=smoothstep(.27,.33,grain(p.xz.mul(vec2(43,37)))),bars=smoothstep(.14,.24,abs(fract(v.div(.0135)).sub(.5))).mul(.55).add(.45)
  // A sole leaves less with every step that it takes further in.
  return sole.mul(dried).mul(bars).mul(exp(door.mul(-.42))).mul(step(one.sub(wet.mul(exp(door.mul(-.55))).mul(.62)),own))
})()
/** How deep the water of a few round puddles lies. Each is a disc in a square of its own, and where two come close they run together. */
const puddles=(size:F)=>Fn(()=>{
  // Only the four nearest squares can reach a point. A slow bend keeps the discs from being perfect.
  const bent=p.xz.mul(1.75).add(whose).add(vec2(grain(p.xz.mul(5.3)),grain(p.xz.mul(5.3).add(31))).sub(.5).mul(.17)).sub(.5).toVar(),near=floor(bent).toVar(),deep=float(0).toVar()
  for(const x of [0,1])for(const z of [0,1]){
    const cell=near.add(vec2(x,z)),lot=speck(cell).toVar(),middle=vec2(speck(cell.add(17)),speck(cell.add(43))).mul(.4).sub(.2).add(vec2(x,z))
    const far=fract(bent).sub(middle).toVar(),wide=size.mul(lot.mul(.45).add(.55)).mul(.78).toVar()
    deep.addAssign(one.sub(dot(far,far).div(wide.mul(wide).max(1e-4))).max(0).pow(2).mul(step(.45,lot)))
  }
  return deep
})()
/** What shoes carry in, by the weather: X is water that lies on the floor, Y the salt at its edge, Z slush and W sand. `door` is how far away
 * the middle of a door is. */
export const carriedIn=(door:F)=>Fn(()=>{
  const at=p.xz,way=door.mul(1.35),reach=exp(way.mul(way).negate()).mul(smoothstep(-.1,.75,abs(p.x)).mul(.65).add(.35)).toVar()
  const shape=grain(at.mul(vec2(4.7,3.9)).add(whose)).mul(.6).add(grain(at.mul(vec2(13,11))).mul(.3)).add(grain(at.mul(41)).mul(.1)).toVar()
  const wet=max(lying,smoothstep(.35,1,surfaceWater).mul(.75)).mul(reach).toVar(),edge=wet.mul(.62).oneMinus().toVar()
  const rain=smoothstep(.35,1,surfaceWater).mul(one.sub(lying)).toVar()
  // Rain drips off coats into a few large, round puddles, and the floor around them is damp for some centimetres.
  const deep=puddles(reach.mul(1.2).min(1)).toVar(),snowy=step(.02,lying)
  // Soles drag a thin film along on the way to the door.
  const drag=smoothstep(.5,.8,grain(at.mul(vec2(2.3,21)).add(whose))).mul(smoothstep(.3,.6,grain(at.mul(vec2(3.1,4.3)).add(whose)))).mul(reach).mul(.42)
  const pool=max(max(smoothstep(.3,.33,deep),smoothstep(.02,.31,deep).mul(.36)),drag).mul(rain)
  const water=max(mix(pool,smoothstep(edge,edge.add(lying.mul(.03).add(.015)),shape),snowy).mul(step(.02,wet)),prints(door,rain)).toVar()
  const salt=smoothstep(edge.sub(.11),edge.sub(.01),shape).mul(one.sub(water)).mul(lying).mul(step(.05,wet)).mul(grain(at.mul(190)).mul(.5).add(grain(at.mul(17)).mul(.6)))
  // Slush falls off the shoes in crumbs, and half of it has melted.
  const lump=grain(at.mul(38).add(whose)).mul(.45).add(grain(at.mul(97)).mul(.33)).add(grain(at.mul(230)).mul(.22)),slush=smoothstep(.6,.76,lump).mul(smoothstep(.5,.9,reach)).mul(lying).mul(smoothstep(.55,.7,grain(at.mul(6.3)))).mul(.7)
  const spot=speck(floor(at.mul(230))).toVar(),drift=smoothstep(.3,.75,shape)
  const sand=step(.955,spot).mul(one.sub(smoothstep(.0015,.006,pixel))).mul(.8).add(.16).mul(drift).mul(reach.mul(.9).add(.08)).mul(sandy)
  return vec4(water,salt,slush,sand)
})()

/** What foreheads and hands leave on a pane at the height of a head, `above` metres over its lower edge. */
export const breathedOn=(place:V3,above:F)=>{
  const at=place.z.div(.8),cell=floor(at),own=speck(vec2(cell.add(whose),sign(place.x).mul(3).add(5))).toVar()
  const from=vec2(fract(at).sub(.5).sub(own.sub(.75).mul(.7)).mul(.8),above.sub(.36).sub(fract(own.mul(31)).mul(.2))).toVar()
  const round=length(from.mul(vec2(1,.78))).add(grain(place.zy.mul(27)).sub(.5).mul(.035))
  const wiped=grain(vec2(from.x.mul(24).add(from.y.mul(31)),from.y.mul(160).sub(from.x.mul(90))))
  return step(.58,own).mul(one.sub(smoothstep(.03,.095,round))).mul(wiped.mul(.6).add(.4))
}
/** Somebody has scratched a name into one pane out of thirty. */
export const tagged=(place:V3,above:F,size:F)=>Fn(()=>{
  const at=place.z.div(1.5),cell=floor(at),own=speck(vec2(cell.add(whose),sign(place.x).mul(7).add(41))).toVar()
  const u=fract(at).sub(.5).mul(1.5).sub(own.sub(.98).mul(9)).mul(sign(place.x)).toVar(),v=above.sub(.2).sub(u.mul(.18)).toVar()
  const pen=(x:F)=>sin(x.mul(71).add(sin(x.mul(37).add(own.mul(90))).mul(2.1))).mul(.026).mul(smoothstep(.115,.09,abs(x)).mul(.7).add(.3))
  const y=pen(u).toVar(),slope=pen(u.add(.001)).sub(y).div(.001),soft=size.mul(.7).add(.0003)
  const cut=(off:F)=>one.sub(smoothstep(soft.mul(.4),soft.add(.0006),off))
  const name=cut(abs(v.sub(y)).div(slope.mul(slope).add(1).sqrt())).mul(step(abs(u),.112))
  const line=cut(abs(v.add(.043).add(u.mul(.09)))).mul(step(abs(u.sub(.01)),.085))
  return select(own.greaterThan(.966),max(name,line).mul(one.sub(smoothstep(.0015,.006,size)).mul(.75).add(.25)),0)
})()
/** Dust that has crept under the cover of a lamp and lies in its corners. `end` is how far it is to the end of the cover. */
export const dusty=(end:F)=>{
  const heap=exp(end.mul(-9)).mul(grain(p.xz.mul(vec2(60,9)).add(whose)).mul(.8).add(.35)),fly=step(.985,speck(floor(p.xz.mul(vec2(95,95)))))
  return one.sub(heap.mul(.42).clamp(0,.6)).mul(one.sub(fly.mul(exp(end.mul(-3))).mul(.45)))
}
