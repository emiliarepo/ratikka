import {grow,type Habit} from './grow.js'
import {timber} from './timber.js'
import {outline,profiles} from './trees.js'

const linden:Habit={trunk:.0135,twig:.00019,base:.17,boughs:30,spread:[66,20],gap:[.026,.017,.0125],share:[.44,.46,.5],angle:[44,42,44],bare:[.2,.14,.1],
  crook:[.09,.14,.18,.2],rise:[.5,.34,.2,.3]}
const birch:Habit={trunk:.0098,twig:.00013,base:.14,boughs:28,spread:[52,24],gap:[.026,.018,.0175],share:[.44,.6,.8],angle:[40,40,34],bare:[.22,.12,.08],
  crook:[.1,.15,.12,.08],rise:[.5,-.1,-1.6,-2.6]}
const maple:Habit={trunk:.0155,twig:.00028,base:.17,fork:[.36,5,34],boughs:14,spread:[66,44],gap:[.05,.036,.027],share:[.42,.42,.46],angle:[42,42,44],bare:[.3,.18,.12],
  crook:[.1,.14,.17,.18],rise:[.75,.55,.5,.5],pairs:true}
const oak:Habit={trunk:.023,twig:.00024,base:.15,fork:[.44,5,44],boughs:17,spread:[80,50],gap:[.038,.027,.02],share:[.46,.46,.48],angle:[54,54,52],bare:[.24,.14,.1],
  crook:[.3,.36,.36,.32],rise:[.42,.34,.3,.3]}
/** Pruned for the traffic: no low boughs, and a slim crown. */
const street=(habit:Habit,close=.62):Habit=>({...habit,base:.32,trunk:habit.trunk*.92,gap:[habit.gap[0]*close,habit.gap[1]*close,habit.gap[2]*close],
  ...habit.fork&&{fork:[habit.fork[0]+.1,habit.fork[1],habit.fork[2]*.8]}})
/** How the broad-leaved trees of Helsinki grow, by the row of `species`. */
export const habits:Readonly<Record<number,Habit>>={
  0:birch,1:linden,7:maple,8:oak,
  9:{...linden,trunk:.0105,twig:.00022,boughs:26,spread:[50,22],gap:[.022,.015,.012]},
  10:{...birch,trunk:.015,boughs:26,spread:[62,30],share:[.5,.8,1],rise:[.5,-.4,-2.4,-3]},
  11:{...linden,trunk:.014,twig:.00024,fork:[.3,4,38],boughs:9,spread:[74,46],gap:[.034,.022,.016]},
  12:street(birch),13:street({...linden,fork:[.42,5,34],boughs:20,spread:[74,34]},1),14:street(maple,.75),15:street(oak,.75)
}
/** Which row of the tables below a species takes: birch, lime, maple, oak, cherry and rowan, willow. */
export const kindOf=(id:number)=>({0:0,12:0,7:2,14:2,8:3,15:3,9:4,11:4,10:5} as Record<number,number>)[id]??1
/** The tint of the bark and how deep its furrows are, and the colour of the twigs. */
export const BARK=[[1,.99,.95,1],[.38,.36,.34,1.2],[.6,.56,.51,.7],[.46,.44,.42,1.9],[.45,.36,.33,.6],[.56,.52,.44,1.6]] as const
export const TWIG=[[.034,.019,.017],[.03,.024,.021],[.044,.035,.028],[.038,.031,.027],[.038,.023,.021],[.075,.056,.026]] as const

const grown=new Map<number,ReturnType<typeof timber>>()
/** The bare trees of a species, near, further and far. They are grown when somebody first asks for them. */
export function bareTree(id:number){
  const known=grown.get(id)
  if(known)return known
  const habit=habits[id],{width}=profiles[id],made=timber(grow(habit,y=>outline(width,habit.base,Math.min(1,y)),41+id),id)
  grown.set(id,made)
  return made
}
