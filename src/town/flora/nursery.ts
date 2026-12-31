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
const lime:Masses={size:.088,flat:.62,apart:.92,hang:1.1}
const coats:Readonly<Record<number,Needles|Leaves>>={
  2:{long:.0078,thick:.00019,apart:.0011,angle:1.05,young:.026,order:3},
  3:{long:.0044,thick:.00027,apart:.0012,angle:1,young:.05,order:2},
  0:{sort:0,size:.0036,area:.33,apart:.9,hang:.9,masses:{size:.075,flat:.8,apart:.72,hang:2.1,thick:.85}},
  1:{sort:1,size:.0045,area:.5,apart:.9,hang:.35,masses:lime},
  7:{sort:2,size:.0077,area:.8,apart:.9,hang:.3,masses:{size:.13,flat:.7,apart:.95,hang:.35}},
  8:{sort:3,size:.0067,area:.31,apart:.9,hang:.15,masses:{size:.105,flat:.6,apart:1.2,hang:.3}},
  9:{sort:6,size:.0165,area:.125,apart:.9,hang:.3,masses:{size:.07,flat:.7,apart:1.1,hang:.6}},
  10:{sort:5,size:.006,area:.216,apart:.9,hang:1.2,masses:{size:.075,flat:.9,apart:1,hang:3}},
  11:{sort:4,size:.0085,area:.4,apart:.9,hang:.4,masses:{size:.1,flat:.6,apart:1.05,hang:.5}},
  12:{sort:0,size:.0035,area:.26,apart:.9,hang:.9,masses:{size:.06,flat:.8,apart:.95,hang:2.3,thick:.9}},
  13:{sort:1,size:.0044,area:.47,apart:.9,hang:.35,masses:lime},
  14:{sort:2,size:.0077,area:.85,apart:.9,hang:.3,masses:{size:.11,flat:.7,apart:.95,hang:.35}},
  15:{sort:3,size:.0067,area:.35,apart:.9,hang:.15,masses:{size:.095,flat:.6,apart:1.15,hang:.3}}}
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
/** No crown is an egg. Its leaders compete, and each has a part of the crown for itself: some got ahead, others stayed behind or were cut, and the sky
 * shows between them. `limit` is the outline of the kind, which none of them leaves. */
function parts(seed:number,base:number,limit:(y:number)=>number,many:number):Reach{
  const r=random(seed*7+3),turn=r()*6.28,all=Array.from({length:many},(_,i)=>{
    const top=i===many-1,t=top?.8+.06*r():.2+.56*((i*.618+r()*.3)%1),y=base+(1-base)*t,whole=limit(y),off=whole*(top?.25*r():.42+.2*r()),a=turn+i*2.4+(r()-.5)*.9
    const wide=top?Math.max(.1,whole*.8):whole*(1+.14*r())-off
    return {x:Math.sin(a)*off,z:Math.cos(a)*off,y,wide:Math.max(wide,.45*whole),high:top?(.99-y):Math.min(y-base*.92,(1-base)*(.2+.14*r()))}
  })
  return (y,x,z)=>{
    const whole=limit(y),far=Math.hypot(x,z)||1
    let most=whole*.5
    for(const p of all){
      const up=(y-p.y)/p.high
      if(Math.abs(up)>=1)continue
      const along=(x*p.x+z*p.z)/far,left=p.wide**2*(1-up*up)-(p.x**2+p.z**2-along**2)
      if(left>0)most=Math.max(most,along+Math.sqrt(left))
    }
    return Math.min(whole,most)
  }
}
/** How a tree grows, and how far it may reach at each height and to each side. */
function plan(id:number,form:number){
  const life=lifeOf(id,form),habit=aged(habits[id],life),{base}=habit,{width}=profiles[id]??{width:0},seed=41+id+form*97,{side,top,wide}=life,thin=seed*2.4
  const whole=(y:number)=>evergreen(id)?evergreenOutline(id===2,y)*(id===2?.98*Math.min(1,Math.max(0,(1-y)/.13))**.5:1):outline(width,base,Math.min(1,y))
  const part=evergreen(id)?whole:parts(seed,base,whole,id===8||id===15?8:id===9?5:7)
  const reach:Reach=(y,x,z)=>{
    const lean=(x*Math.sin(thin)+z*Math.cos(thin))/(Math.hypot(x,z)||1),own=part(y,x,z)*wide*(1-(1-side)*Math.max(0,lean)**.7)
    // The top of one that was lopped is broad.
    return own*(top<1?Math.min(1,Math.max(0,(top-y)/.08))**.5:1)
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
