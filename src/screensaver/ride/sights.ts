/** Where Helsinki looks best from a rail, and which part of a journey to film. */
interface Sight {name:string;x:number;z:number;
  /** Metres around it that belong to it. */
  room:number
  /** Up to 1. */
  worth:number}
/** Metres east and south of the Central Station's zero point, like everything in the city. */
const sights:readonly Sight[]=([
  ['Senate Square',227,95,170,1],['Market Square',348,257,190,1],['Eteläranta',370,526,220,.9],['Aleksanterinkatu',24,105,170,.9],
  ['Kruununhaka',531,83,190,.9],['Kruununhaka',410,-240,190,.85],['Kruununhaka',344,-469,200,.85],
  ['Rautatientori',-54,-169,150,.8],['Kaisaniemi',150,-330,170,.75],['Central Station',-275,-57,170,.85],
  ['Mannerheimintie',-460,-64,180,.85],['Mannerheimintie',-206,116,170,.8],['Mannerheimintie',-690,-450,260,.8],['Mannerheimintie',-928,-945,270,.75],
  ['Hakaniemi bridge',245,-740,220,1],['Hakaniemi',234,-1039,170,.75],['Karhupuisto',362,-1539,170,.8],
  ['Nihti',1730,-880,240,.9],['Kruunuvuorensilta',2100,-780,260,.95],['Kruunuvuorensilta',2500,-580,360,1],['Kruunuvuorensilta',3000,-350,360,1],['Kruunuvuorensilta',3480,-120,300,1],
  ['Katajanokka',935,273,230,.85],['Katajanokka',1323,621,200,.7],['Katajanokka',1500,320,200,.7],
  ['The south shore',580,929,260,.8],['Kaivopuisto',492,1149,220,.8],['Ullanlinna',80,1280,220,.7],['Ullanlinna',-29,737,200,.8],
  ['Viiskulma',-252,968,170,.85],['Punavuori',-374,795,170,.8],['Punavuori',-420,566,160,.7],['Hietalahti',-830,852,180,.75],
  ['Crusell bridge',-2040,1164,220,.75],['Eiranranta',-760,1640,230,.65],
  ['Töölönlahti',-430,-900,380,.8],['Linnanmäki',-280,-2340,170,.6],
] as const).map(([name,x,z,room,worth])=>({name,x,z,room,worth}))

/** How good it looks here, 0 to 1, and what the place is called. */
export function sight(x:number,z:number):{beauty:number;place?:string}{
  let beauty=0,place:string|undefined
  for(const s of sights){
    const here=s.worth*Math.min(1,2.4*(1-Math.hypot(x-s.x,z-s.z)/s.room))
    if(here>beauty){beauty=here;place=s.name}
  }
  return {beauty,place}
}

/** Where the vehicle is at a time of its journey, in seconds from now. */
export interface Step {t:number;s:number;beauty:number;place?:string}
export interface Stretch {
  /** Seconds from now to the first picture, and from there to the last. */
  start:number;seconds:number
  beauty:number;place:string}
const GOOD=.5,GAP=25,LEAD=14
export const SHORTEST=40,LONGEST=150
/** The best part of the way ahead. It begins a little before the sight, with the vehicle on the move. */
export function stretch(way:readonly Step[]):Stretch|undefined{
  let best:Stretch|undefined
  for(let a=0;a<way.length;a++){
    if(way[a].beauty<GOOD)continue
    let b=a
    for(let n=a;n<way.length&&way[n].t-way[b].t<=GAP;n++)if(way[n].beauty>=GOOD)b=n
    let from=a
    while(from>0&&way[a].t-way[from-1].t<=LEAD)from--
    while(from<b&&way[from+1].s-way[from].s<3*(way[from+1].t-way[from].t))from++
    const start=way[from].t,seconds=Math.min(LONGEST,way[b].t-start)
    const shown=way.slice(from,b+1).filter(({t})=>t<=start+seconds)
    const beauty=shown.reduce((sum,p)=>sum+p.beauty,0)/shown.length*Math.min(1,.4+.6*seconds/80)
    const place=shown.reduce((top,p)=>p.beauty>top.beauty?p:top).place??''
    if(seconds>=SHORTEST&&beauty>(best?.beauty??0))best={start,seconds,beauty,place}
    a=b
  }
  return best
}
