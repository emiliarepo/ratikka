import {evergreenOutline,evergreenWidth,outline,profiles,species} from './crowns.js'
import {grow,type Habit} from './grow.js'
import {fullness,FULL} from './fullness.js'
import {portrait,type Portrait} from './portrait.js'
import type {Season} from './atlas.js'
import type {Masses,Reach} from './mass.js'
import {random} from '../../core/random.js'
import {timber,type Leaves,type Needles,type Timber} from './timber.js'

// What grows the trees, without Three and without the page, so that a worker can load it.
const linden:Habit={trunk:.0135,twig:.00019,base:.17,boughs:18,spread:[66,20],gap:[.026,.017,.0125],share:[.44,.46,.5],angle:[44,42,44],bare:[.2,.14,.1],
  crook:[.15,.2,.22,.22],rise:[.5,.34,.2,.3],arch:.55,uneven:.4,fork:[.46,4,27]}
const birch:Habit={trunk:.0098,twig:.00009,base:.14,boughs:28,spread:[52,24],gap:[.026,.0155,.0105],share:[.44,.62,.95],angle:[40,40,34],bare:[.22,.12,.08],
  crook:[.1,.15,.12,.08],rise:[.5,-.1,-1.6,-2.6]}
const maple:Habit={trunk:.0155,twig:.00028,base:.17,fork:[.3,5,40],boughs:14,spread:[78,54],gap:[.054,.041,.032],share:[.42,.42,.46],angle:[42,42,44],bare:[.3,.18,.12],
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
const lime:Masses={size:.066,flat:.6,apart:1.9,hang:1.1}
const coats:Readonly<Record<number,Needles|Leaves>>={
  2:{long:.0078,thick:.00019,apart:.0011,angle:1.05,young:.026,order:3},
  3:{long:.0044,thick:.00027,apart:.0012,angle:1,young:.05,order:2},
  0:{sort:0,size:.0036,area:.33,apart:.9,hang:.9,masses:{size:.075,flat:.8,apart:.72,hang:2.1,thick:.85}},
  1:{sort:1,size:.0045,area:.197,apart:.9,hang:.35,masses:lime},
  7:{sort:2,size:.0077,area:.26,apart:.9,hang:.3,masses:{size:.085,flat:.55,apart:2.4,hang:.35}},
  8:{sort:3,size:.0067,area:.31,apart:.9,hang:.15,masses:{size:.075,flat:.55,apart:1.25,hang:.3}},
  9:{sort:6,size:.0165,area:.095,apart:.9,hang:.3,masses:{size:.07,flat:.7,apart:1.1,hang:.6}},
  10:{sort:5,size:.006,area:.216,apart:.9,hang:1.2,masses:{size:.075,flat:.9,apart:1,hang:3}},
  11:{sort:4,size:.0085,area:.33,apart:.9,hang:.4,masses:{size:.07,flat:.6,apart:1.25,hang:.5}},
  12:{sort:0,size:.0035,area:.18,apart:.9,hang:.9,masses:{size:.06,flat:.8,apart:.95,hang:2.3,thick:.9}},
  13:{sort:1,size:.0044,area:.4,apart:.9,hang:.35,masses:lime},
  14:{sort:2,size:.0077,area:.244,apart:.9,hang:.3,masses:{size:.078,flat:.55,apart:2.53,hang:.35}},
  15:{sort:3,size:.0067,area:.35,apart:.9,hang:.15,masses:{size:.075,flat:.55,apart:1.2,hang:.3}}}
/** On Ultra the limes and maples have more leaves, on more and smaller masses. So the sky shows in many small gaps, and each leaf is one of many. */
const rich:Readonly<Record<number,{area:number;masses:Partial<Masses>}>>={
  1:{area:.42,masses:{size:.052,apart:1.45}},13:{area:.6,masses:{size:.052,apart:1.45}},7:{area:.62,masses:{size:.058,apart:1.6}},14:{area:.6,masses:{size:.058,apart:1.6}}}
/** Pruned for the traffic: no low boughs, and a slim crown. */
const street=(habit:Habit,close=.62):Habit=>({...habit,base:.32,trunk:habit.trunk*.92,gap:[habit.gap[0]*close,habit.gap[1]*close,habit.gap[2]*close],
  ...habit.fork&&{fork:[habit.fork[0]+.1,habit.fork[1],habit.fork[2]*.8]}})
/** How the trees of Helsinki grow, by the row of `species`. */
export const habits:Readonly<Record<number,Habit>>={
  0:birch,1:linden,2:pine,3:spruce,7:maple,8:oak,
  9:{...linden,trunk:.0105,twig:.00022,fork:[.45,3,18],boughs:18,spread:[56,26],gap:[.034,.024,.018],arch:.2},
  10:{...birch,trunk:.015,twig:.00011,gap:[.026,.0165,.0135],boughs:26,spread:[62,30],share:[.5,.8,1],rise:[.5,-.4,-2.4,-3]},
  11:{...linden,trunk:.014,twig:.00024,fork:[.3,4,38],boughs:9,spread:[74,46],gap:[.034,.022,.016]},
  12:street(birch,1),13:street({...linden,trunk:.0175,fork:[.29,4,25],boughs:12,spread:[70,40],arch:.3},1.3),14:street({...maple,gap:[.05,.036,.027],fork:[.36,5,34],spread:[66,44]},.75),15:street(oak,.75)
}
/** The most forms that a kind has. */
export const MOST=5
/** How many different trees there are of a kind. Those that are everywhere have the most, as each takes about fifteen megabytes. */
export const formsOf=(id:number,many:number)=>Math.min(many,id===1||id===7?5:id===13?4:id===14?3:id===12||id<4?2:1)
/** From this form on, limes and maples are those of a street: as wide as any, but with their lowest boughs taken off over the road. */
export const LIFTED=2
const lifted=(id:number,form:number)=>(id===1||id===7)&&form>=LIFTED
/** The form of one that was planted later than its neighbours. */
export const YOUNG_ONE=1
/** Which of them a tree is, by its species or the number of that, where there are `many` at most. */
export const formOf=(id:number|string,seed:number,many=MOST)=>(Math.imul(seed^0x2545f491,2246822519)>>>16)%formsOf(typeof id==='string'?(species as readonly string[]).indexOf(id):id,many)
/** How the trees of a kind differ: a full one, a young one with steep boughs that was planted later, an old one that has lost much of one side, and one
 * that was lopped and has a flat top. `side` is what is left of the reach on the thin side, `top` where the crown ends, and `leaves` how many it has. */
const LIVES=[{boughs:1,steep:1,side:.84,top:1,wide:1,leaves:1},{boughs:.8,steep:.74,side:.9,top:1,wide:.86,leaves:.84},{boughs:.84,steep:1.12,side:.42,top:.95,wide:1,leaves:.78},{boughs:1,steep:1.1,side:.72,top:.84,wide:1,leaves:.95}] as const
/** Those of a street, where nobody lets a tree lose one side. */
const ROWS=[{boughs:1,steep:1.06,side:.86,top:1,wide:1,leaves:1},{boughs:.86,steep:1.16,side:.72,top:.95,wide:1,leaves:.9},{boughs:1.12,steep:.88,side:.8,top:1,wide:1,leaves:1}] as const
/** The second pine is an old one that the wind has shaped, as a slender one would have hardly any needles. */
const lifeOf=(id:number,form:number)=>lifted(id,form)?ROWS[form-LIFTED]:LIVES[id===2&&form?2:form]
const aged=(habit:Habit,{boughs,steep}:{boughs:number;steep:number}):Habit=>{
  return {...habit,boughs:Math.round(habit.boughs*boughs),spread:[habit.spread[0]*steep,habit.spread[1]*steep],trunk:habit.trunk*(2-boughs)}
}
/** How the boughs of a kind share the room: how many carry leaves of their own, how far out and how wide and high each cloud of them is as shares of the
 * crown, and what is left of it between them. No limb grows where nothing is left, so holes come from `apart` and `area` in `coats` and not from a small `core`. */
interface Share {many:number;out:readonly [least:number,more:number];wide:readonly [least:number,more:number];high:readonly [least:number,more:number];core:number}
const BROAD:Share={many:17,out:[.6,.36],wide:[.32,.18],high:[.08,.06],core:0.66}
const shares:Readonly<Record<number,Share>>={
  0:{many:20,out:[.4,.4],wide:[.24,.18],high:[.1,.1],core:.4},12:{many:12,out:[.45,.4],wide:[.26,.2],high:[.1,.1],core:.3},13:{many:15,out:[.62,.38],wide:[.36,.2],high:[.08,.07],core:0.66},
  7:{many:16,out:[.7,.3],wide:[.38,.16],high:[.09,.05],core:.66},14:{many:16,out:[.62,.36],wide:[.36,.18],high:[.08,.06],core:0.66},8:{many:18,out:[.5,.36],wide:[.24,.18],high:[.06,.07],core:.32},
  9:{many:14,out:[.42,.4],wide:[.36,.22],high:[.12,.1],core:.62},10:{many:15,out:[.42,.38],wide:[.28,.18],high:[.14,.12],core:.34}}
/** No crown is an egg. A bough that got light grew on and carries a cloud of leaves at its end, and what stood in its shade died. So the crown is a few
 * clouds one above the other, with the sky and bare boughs between them. `limit` is the outline of the kind, which none of them leaves. */
function parts(seed:number,base:number,limit:(y:number)=>number,{many,out,wide,high,core}:Share):Reach{
  const r=random(seed*7+3),turn=r()*6.28,all=Array.from({length:many},(_,i)=>{
    // They climb around the trunk, each in the gap that the last two left. Two at the top compete.
    const top=i>=many-2,t=top?.84+.08*(i-many+2)+.04*r():.1+.7*(i+.8*r())/(many-2),y=base+(1-base)*t,whole=limit(y),off=whole*(top?.3*r()+.12:out[0]+out[1]*r()),a=turn+i*2.4+(r()-.5)*1.1
    const own=Math.max(.05,limit(base+(1-base)*.4))*(wide[0]+wide[1]*r())*(top?.9:1)
    return {x:Math.sin(a)*off,z:Math.cos(a)*off,y,wide:Math.min(own,whole*1.06-off+.02),high:Math.min((1-base)*(high[0]+high[1]*r())*1.4,.995-y)}
  })
  return (y,x,z)=>{
    const whole=limit(y),far=Math.hypot(x,z)||1
    let most=whole*core
    for(const p of all){
      const up=(y-p.y)/p.high
      // Flat below and round above.
      if(up>=1||up<=-.62)continue
      const along=(x*p.x+z*p.z)/far,left=p.wide**2*(up>0?1-up*up:1-(up/.62)**4)-(p.x**2+p.z**2-along**2)
      if(left>0)most=Math.max(most,along+Math.sqrt(left))
    }
    return Math.min(whole,most)
  }
}
/** What the saw leaves of a lime or maple along a street, as a share of its width: at -x, over the road, the boughs are gone up to where a lorry passes. Elsewhere only
 * those that hang into the way of people are. A young one is lower and has a bare stem all around. */
function sawn(y:number,towards:number,young:boolean){
  const road=Math.max(0,Math.min(1,(-towards-.1)/.5)),from=young?.3+.05*road:.2+.14*road
  return .06+.62*Math.max(0,Math.min(1,(y-from)/.12))**.7
}
/** How a tree grows, and how far it may reach at each height and to each side. */
function plan(id:number,form:number,deep:boolean){
  const life=lifeOf(id,form),habit=aged(habits[id],life),{base}=habit,{width}=profiles[id]??{width:0},seed=41+id+form*97,{side,top,wide}=life,thin=seed*2.4,cut=lifted(id,form)||(id===1||id===7)&&form===YOUNG_ONE,share=shares[id===15?8:id]??BROAD
  const whole=(y:number)=>evergreen(id)?evergreenOutline(id===2,y)*(id===2?.98*Math.min(1,Math.max(0,(1-y)/.13))**.5:1):outline(width,base,Math.min(1,y))
  const pruned=id>=12,part=evergreen(id)?whole:parts(seed,base,whole,deep&&id in rich?{...share,core:cut?.94:.86}:share)
  const reach:Reach=(y,x,z)=>{
    const lean=(x*Math.sin(thin)+z*Math.cos(thin))/(Math.hypot(x,z)||1),grown=part(y,x,z)*wide*(1-(1-side)*Math.max(0,lean)**.7)
    // Along a street the saw keeps the crown off the wall, at +x, and over the road, at -x, it takes the low boughs away for the lorries.
    const towards=x/(Math.hypot(x,z)||1),own=cut?Math.min(grown,sawn(y,towards,form===YOUNG_ONE)*width):!pruned?grown:Math.min(grown,towards>0?width*(deep?.38:.31)/Math.max(.01,towards):towards<-.35&&y<base+.16?width*(.05+.9*Math.max(0,y-base)):9)
    // The top of one that was lopped is broad.
    return own*(top<1?Math.min(1,Math.max(0,(top-y)/.08))**.5:1)
  }
  return {habit,reach,seed}
}
/** How far a tree may reach at a height and to one side. */
export const reachOf=(id:number,form:number,deep=true)=>plan(id,form,deep).reach
/** The wood of one tree of a kind. */
export function growWood(id:number,form=0,deep=true){
  const {habit,reach,seed}=plan(id,form,deep)
  return grow(habit,reach,seed)
}
const coatOf=(id:number,form:number,deep:boolean)=>{
  const coat=coats[id],more=deep?rich[id]:undefined
  return 'area' in coat?{...coat,area:(more?.area??coat.area)*lifeOf(id,form).leaves,masses:{...coat.masses,...more?.masses}}:coat
}
/** One tree of a kind with its leaves or needles, `deep` as Ultra has it. The same numbers give the same tree. */
export const growTree=(id:number,form=0,deep=true):Timber=>timber(growWood(id,form,deep),id+form*5,coatOf(id,form,deep),plan(id,form,deep).reach,deep)
/** The picture of a tree for far away, as it looks in a season. */
export const paintTree=(tree:Timber,id:number,season:Season):Portrait=>portrait(tree,id===2||id===3?evergreenWidth[id]:profiles[id].width,evergreen(id)?{full:()=>1,size:1,snow:season==='winter'}:
  {full:height=>fullness(season,height),size:FULL[season][1],snow:season==='winter'})
