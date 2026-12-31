import {DECK,FLOOR,flights,inCity,inYard,tunnelFloor,type Spot} from '../../stations/rail/central-tunnel-plan.js'
import type {Node,Passage} from './index.js'

const at=(u:number,v:number,room:number,h=FLOOR):Node=>[...inCity(u,v,h),room]
/** The middle of the way, from the mouth in the park to the hall under Elielinaukio, and through the link to Kaisantunneli. */
const way={park:at(46,-248.6,1.6,1.79),mouth:at(16,-248.2,1.1),east:at(-9,-246.9,1.6),steps:at(-14.4,-243.7,.4),corner:at(-14.8,-246.4,.6),first:at(-24,-246.8,1.5),second:at(-40,-245.4,1.4),
  third:at(-56,-242,1.3),bend:at(-65.6,-237,1.3),fork:at(-71.6,-229.8,1.2),middle:at(-78,-217,1.6),west:at(-84.8,-201.6,1.6),hall:at(-88.3,-195.2,1),
  door:at(-70.4,-235.1,.4),link:at(-81.8,-244,.6),turn:at(-84.8,-247,.7),kaisa:at(-85.6,-254.2,1.4),lane:at(-92,-257.2,.9),cape:at(-110,-254.8,.9),flat:at(-138,-251.2,.9),far:at(-148,-250,.9,.55),eliel:at(-174,-246.4,.9,3.02)}
const near={w16960360:'first',w16960321:'second',w1176578922:'bend',w470004897:'steps',w1148057158:'hall'} as const
const stair=(id:string)=>Object.hasOwn(near,id)
const nodes:Record<string,Node>={...way},links:[string,string][]=[
  ['park','mouth'],['mouth','east'],['east','first'],['east','steps'],['steps','corner'],['corner','first'],['first','second'],['second','third'],['third','bend'],['bend','fork'],['fork','middle'],['middle','west'],['west','hall'],
  ['fork','door'],['bend','door'],['door','link'],['link','turn'],['turn','kaisa'],['kaisa','lane'],['lane','cape'],['cape','flat'],['flat','far'],['far','eliel']
]
for(const {id,foot,head,width} of flights){
  if(!stair(id))continue
  // The wide stair has a rail along its middle, so people keep to one half.
  const l=Math.hypot(head[0]-foot[0],head[1]-foot[1]),du=(head[0]-foot[0])/l,dv=(head[1]-foot[1])/l,aside=width>3?1:0
  const on=(t:number):Spot=>[foot[0]+du*t-dv*aside,foot[1]+dv*t+du*aside]
  nodes[id+'-before']=at(...on(-.7),.3)
  nodes[id+'-foot']=at(...on(0),.3)
  nodes[id+'-head']=at(...on(l),.3,DECK)
  nodes[id]=at(...on(l+4),.4,DECK)
  links.push([near[id as keyof typeof near],id+'-before'],[id+'-before',id+'-foot'],[id+'-foot',id+'-head'],[id+'-head',id])
}

/** The station underpass, day and night: from the park and from Elielinaukio to the trains. */
export const centralUnderpass:Passage={
  id:'central-underpass',centre:inCity(-58,-238,FLOOR),reach:110,nodes,links,rate:1.7,most:120,
  ends:{park:.2,eliel:.12,w16960360:.13,w16960321:.13,w1176578922:.13,w470004897:.09,w1148057158:.2},
  open:(x,z)=>!!tunnelFloor(...inYard(x,z))
}
