import {evergreenOutline,evergreenWidth,outline,profiles} from './crowns.js'
import {grow,type Habit} from './grow.js'
import {fullness,FULL} from './fullness.js'
import {portrait,type Portrait} from './portrait.js'
import type {Season} from './atlas.js'
import type {Masses,Reach} from './mass.js'
import {random} from '../../core/random.js'
import {timber,type Leaves,type Needles,type Timber} from './timber.js'

// What grows the trees, without Three and without the page, so that a worker can load it.
const linden:Habit={trunk:.0135,twig:.00019,base:.17,boughs:30,spread:[66,20],gap:[.026,.017,.0125],share:[.44,.46,.5],angle:[44,42,44],bare:[.2,.14,.1],
  crook:[.15,.2,.22,.22],rise:[.5,.34,.2,.3],arch:.55,uneven:.4}
const birch:Habit={trunk:.0098,twig:.00009,base:.14,boughs:28,spread:[52,24],gap:[.026,.0155,.0105],share:[.44,.62,.95],angle:[40,40,34],bare:[.22,.12,.08],
  crook:[.1,.15,.12,.08],rise:[.5,-.1,-1.6,-2.6]}
const maple:Habit={trunk:.0155,twig:.00028,base:.17,fork:[.36,5,34],boughs:14,spread:[66,44],gap:[.05,.036,.027],share:[.42,.42,.46],angle:[42,42,44],bare:[.3,.18,.12],
  crook:[.1,.14,.17,.18],rise:[.75,.55,.5,.5],pairs:true}
const oak:Habit={trunk:.023,twig:.00024,base:.15,fork:[.44,5,44],boughs:17,spread:[80,50],gap:[.038,.027,.02],share:[.46,.46,.48],angle:[54,54,52],bare:[.24,.14,.1],
  crook:[.3,.36,.36,.32],rise:[.42,.34,.3,.3]}
// Boughs of a pine are crooked and low ones die, so the crown sits high. A spruce keeps its boughs, and the shoots hang from them.
const pine:Habit={even:true,trunk:.0115,twig:.00028,base:.46,boughs:26,spread:[92,38],gap:[.022,.0125,.0085],share:[.46,.42,.55],angle:[52,50,46],bare:[.42,.3,.15],
  crook:[.26,.3,.3,.2],rise:[.55,.6,.8,1]}
const spruce:Habit={even:true,trunk:.0115,twig:.0002,base:.045,boughs:92,spread:[106,46],gap:[.0095,.0085,.02],share:[.42,.46,.4],angle:[56,50,50],bare:[.1,.06,.1],
  crook:[.06,.1,.12,.1],rise:[.35,-.4,-.9,-.4]}
/** Trees that keep their needles in winter. */
export const evergreen=(id:number)=>id===2||id===3
/** Masses like shingles, with hanging rims. */
const lime:Masses={size:.088,flat:.62,apart:.92,leaves:27000,hang:1.1}
const coats:Readonly<Record<number,Needles|Leaves>>={
  2:{long:.0078,thick:.00019,apart:.0011,angle:1.05,young:.026,order:3},
  3:{long:.0044,thick:.00027,apart:.0012,angle:1,young:.05,order:2},
  0:{size:.0047,wide:.82,apart:.0031,hang:.9,masses:{size:.075,flat:.8,apart:.72,leaves:28000,hang:2.1,thick:.85}},
  1:{size:.0056,wide:.95,apart:.0042,hang:.35,masses:lime},
  7:{size:.0066,wide:1.05,apart:.0044,hang:.3,masses:{size:.13,flat:.7,apart:.95,leaves:27000,hang:.35}},
  8:{size:.0056,wide:.66,apart:.0042,hang:.15,masses:{size:.105,flat:.6,apart:1.2,leaves:26000,hang:.3}},
  9:{size:.0052,wide:.5,apart:.005,hang:.3,masses:{size:.07,flat:.7,apart:1.1,leaves:17000,hang:.6}},
  10:{size:.0062,wide:.28,apart:.007,hang:1.2,masses:{size:.075,flat:.9,apart:1,leaves:24000,hang:3}},
  11:{size:.006,wide:.62,apart:.0056,hang:.4,masses:{size:.1,flat:.6,apart:1.05,leaves:22000,hang:.5}},
  12:{size:.0042,wide:.8,apart:.0031,hang:.9,masses:{size:.06,flat:.8,apart:.95,leaves:19000,hang:2.3,thick:.9}},
  13:{size:.0056,wide:.95,apart:.0042,hang:.35,masses:lime},
  14:{size:.007,wide:1.05,apart:.0044,hang:.3,masses:{size:.11,flat:.7,apart:.95,leaves:24000,hang:.35}},
  15:{size:.006,wide:.66,apart:.0042,hang:.15,masses:{size:.095,flat:.6,apart:1.15,leaves:24000,hang:.3}}}
/** Pruned for the traffic: no low boughs, and a slim crown. */
const street=(habit:Habit,close=.62):Habit=>({...habit,base:.32,trunk:habit.trunk*.92,gap:[habit.gap[0]*close,habit.gap[1]*close,habit.gap[2]*close],
  ...habit.fork&&{fork:[habit.fork[0]+.1,habit.fork[1],habit.fork[2]*.8]}})
/** How the trees of Helsinki grow, by the row of `species`. */
export const habits:Readonly<Record<number,Habit>>={
  0:birch,1:linden,2:pine,3:spruce,7:maple,8:oak,
  9:{...linden,trunk:.0105,twig:.00022,boughs:26,spread:[50,22],gap:[.022,.015,.012]},
  10:{...birch,trunk:.015,twig:.00011,gap:[.026,.0165,.0135],boughs:26,spread:[62,30],share:[.5,.8,1],rise:[.5,-.4,-2.4,-3]},
  11:{...linden,trunk:.014,twig:.00024,fork:[.3,4,38],boughs:9,spread:[74,46],gap:[.034,.022,.016]},
  12:street(birch,.8),13:street({...linden,fork:[.42,5,34],boughs:20,spread:[74,34]},1),14:street(maple,.75),15:street(oak,.75)
}
/** How many different trees there are of a kind. Those that are everywhere have the most, as each takes about fifteen megabytes. */
export const formsOf=(id:number,many:number)=>Math.min(many,id===13?4:id===1?3:id===12||id===14||id<4?2:1)
/** How the trees of a kind differ: a full one, a slender young one with steep boughs, an old one that has lost much of one side, and one that was
 * lopped and has a flat top. `side` is what is left of the reach on the thin side, and `top` where the crown ends. */
const LIVES=[{boughs:1,steep:1,side:.86,top:1,wide:1},{boughs:1.1,steep:.8,side:.9,top:1,wide:.84},{boughs:.84,steep:1.12,side:.5,top:.97,wide:1},{boughs:1,steep:1.08,side:.76,top:.87,wide:1}] as const
/** The second pine is an old one that the wind has shaped, as a slender one would have hardly any needles. */
const lifeOf=(id:number,form:number)=>LIVES[id===2&&form?2:form]
const aged=(habit:Habit,{boughs,steep}:typeof LIVES[number]):Habit=>{
  return {...habit,boughs:Math.round(habit.boughs*boughs),spread:[habit.spread[0]*steep,habit.spread[1]*steep],trunk:habit.trunk*(2-boughs)}
}
/** No crown is a ball. Here and there a bough has died or stayed behind, and the outline falls back by up to two fifths of the way to the trunk. */
function dents(seed:number){
  const r=random(seed*7+3),all=Array.from({length:11},(_,i)=>{
    const a=i*2.4+r()*1.6,y=.34+.66*r()
    return {x:Math.sin(a),z:Math.cos(a),y,deep:.2+.32*r(),wide:.3+.35*r(),high:.06+.08*r()}
  })
  return (y:number,x:number,z:number)=>{
    const far=Math.hypot(x,z)||1
    let least=1
    for(const d of all){
      const across=(1-(x*d.x+z*d.z)/far)*2/(d.wide*d.wide),up=((y-d.y)/d.high)**2
      least=Math.min(least,1-d.deep*Math.exp(-across-up))
    }
    return least
  }
}
/** How a tree grows, and how far it may reach at each height and to each side. */
function plan(id:number,form:number){
  const life=lifeOf(id,form),habit=aged(habits[id],life),{base}=habit,{width}=profiles[id]??{width:0},seed=41+id+form*97,hollow=dents(seed),{side,top,wide}=life,thin=seed*2.4
  const whole=(y:number)=>evergreen(id)?evergreenOutline(id===2,y)*(id===2?.98*Math.min(1,Math.max(0,(1-y)/.13))**.5:1):outline(width,base,Math.min(1,y))
  const reach:Reach=(y,x,z)=>{
    const lean=(x*Math.sin(thin)+z*Math.cos(thin))/(Math.hypot(x,z)||1),own=whole(y)*wide*(1-(1-side)*Math.max(0,lean)**.7)
    // The top of one that was lopped is broad.
    return own*(id===3?1:hollow(y,x,z))*(top<1?Math.min(1,Math.max(0,(top-y)/.08))**.5:1)
  }
  return {habit,reach,seed}
}
/** The wood of one tree of a kind. */
export function growWood(id:number,form=0){
  const {habit,reach,seed}=plan(id,form)
  return grow(habit,reach,seed)
}
/** One tree of a kind with its leaves or needles. The same numbers give the same tree. */
export const growTree=(id:number,form=0):Timber=>timber(growWood(id,form),id+form*5,coats[id],plan(id,form).reach)
/** The picture of a tree for far away, as it looks in a season. */
export const paintTree=(tree:Timber,id:number,season:Season):Portrait=>portrait(tree,id===2||id===3?evergreenWidth[id]:profiles[id].width,evergreen(id)?{full:()=>1,size:1,snow:season==='winter'}:
  {full:height=>fullness(season,height),size:FULL[season][1],snow:season==='winter'})
