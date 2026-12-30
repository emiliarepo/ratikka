import {grow,type Habit} from './grow.js'
import {timber,type Leaves,type Needles} from './timber.js'
import {evergreenOutline,outline,profiles} from './trees.js'

const linden:Habit={trunk:.0135,twig:.00019,base:.17,boughs:30,spread:[66,20],gap:[.026,.017,.0125],share:[.44,.46,.5],angle:[44,42,44],bare:[.2,.14,.1],
  crook:[.09,.14,.18,.2],rise:[.5,.34,.2,.3]}
const birch:Habit={trunk:.0098,twig:.00013,base:.14,boughs:28,spread:[52,24],gap:[.026,.018,.0175],share:[.44,.6,.8],angle:[40,40,34],bare:[.22,.12,.08],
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
const coats:Readonly<Record<number,Needles|Leaves>>={
  2:{long:.0078,thick:.00019,apart:.0011,angle:1.05,young:.026,order:3},
  3:{long:.0044,thick:.00027,apart:.0012,angle:1,young:.05,order:2},
  0:{size:.0044,wide:.8,apart:.0062,hang:.9,edge:[.26,.5,.62,.27]},1:{size:.0074,wide:.95,apart:.005,hang:.35,edge:[.08,.33,.4,.5]},7:{size:.0092,wide:1.05,apart:.0066,hang:.3,edge:[.1,.42,.5,.5]},8:{size:.0078,wide:.62,apart:.005,hang:.15,edge:[.3,.3,.66,.5]},
  9:{size:.0085,wide:.45,apart:.0085,hang:.3,edge:[.25,.4,.6,.5]},10:{size:.0105,wide:.26,apart:.0125,hang:1.2,edge:[.3,.5,.65,.36]},11:{size:.0098,wide:.6,apart:.01,hang:.4,edge:[.2,.38,.52,.5]},
  12:{size:.0052,wide:.8,apart:.0058,hang:.9,edge:[.26,.5,.62,.27]},13:{size:.0086,wide:.95,apart:.0054,hang:.35,edge:[.08,.33,.4,.5]},14:{size:.0105,wide:1.05,apart:.0068,hang:.3,edge:[.1,.42,.5,.5]},15:{size:.0086,wide:.62,apart:.0052,hang:.15,edge:[.3,.3,.66,.5]}}
/** Pruned for the traffic: no low boughs, and a slim crown. */
const street=(habit:Habit,close=.62):Habit=>({...habit,base:.32,trunk:habit.trunk*.92,gap:[habit.gap[0]*close,habit.gap[1]*close,habit.gap[2]*close],
  ...habit.fork&&{fork:[habit.fork[0]+.1,habit.fork[1],habit.fork[2]*.8]}})
/** How the trees of Helsinki grow, by the row of `species`. */
export const habits:Readonly<Record<number,Habit>>={
  0:birch,1:linden,2:pine,3:spruce,7:maple,8:oak,
  9:{...linden,trunk:.0105,twig:.00022,boughs:26,spread:[50,22],gap:[.022,.015,.012]},
  10:{...birch,trunk:.015,boughs:26,spread:[62,30],share:[.5,.8,1],rise:[.5,-.4,-2.4,-3]},
  11:{...linden,trunk:.014,twig:.00024,fork:[.3,4,38],boughs:9,spread:[74,46],gap:[.034,.022,.016]},
  12:street(birch),13:street({...linden,fork:[.42,5,34],boughs:20,spread:[74,34]},1),14:street(maple,.75),15:street(oak,.75)
}
/** Which row of the tables below a species takes: birch, lime, maple, oak, cherry and rowan, willow, pine, spruce. */
export const kindOf=(id:number)=>({0:0,12:0,7:2,14:2,8:3,15:3,9:4,11:4,10:5,2:6,3:7} as Record<number,number>)[id]??1
/** The tint of the bark and how deep its furrows are, and the colour of the twigs. */
export const BARK=[[1,.99,.95,1],[.38,.36,.34,1.2],[.6,.56,.51,.7],[.46,.44,.42,1.9],[.45,.36,.33,.6],[.56,.52,.44,1.6],[.62,.5,.42,1.5],[.6,.52,.45,1]] as const
export const TWIG=[[.034,.019,.017],[.03,.024,.021],[.044,.035,.028],[.038,.031,.027],[.038,.023,.021],[.075,.056,.026],[.13,.066,.036],[.06,.042,.03]] as const

const grown=new Map<number,ReturnType<typeof timber>>()
/** The colour of needles in the light. */
export const NEEDLE={2:[.07,.1,.046],3:[.04,.066,.03]} as const
/** The trees of a species without leaves, near, further and far. They are grown when somebody first asks for them. */
export function bareTree(id:number){
  const known=grown.get(id)
  if(known)return known
  const habit=habits[id],reach=evergreen(id)?(y:number)=>evergreenOutline(id===2,y):(y:number)=>outline(profiles[id].width,habit.base,Math.min(1,y))
  const made=timber(grow(habit,reach,41+id),id,coats[id])
  grown.set(id,made)
  return made
}
