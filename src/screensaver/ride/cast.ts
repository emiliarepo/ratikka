/** Chooses the next vehicle and moment, so that an evening of it has variety. */
export type Vehicle='tram'|'old tram'|'pub tram'|'train'|'metro'
export interface Candidate {
  id:string
  line:string
  vehicle:Vehicle
  /** Seconds until its last stop. */
  left:number
  /** Seconds until it reaches a long bridge, or Infinity. */
  bridge:number
  /** Metres from the middle of the city. */
  centre:number
  /** Share of the next minutes that runs in the open. */
  open:number
}
export interface Told {line:string;vehicle:Vehicle}
export type Random=()=>number

const appeal:Record<Vehicle,number>={tram:1,'old tram':1.15,'pub tram':2.6,train:.8,metro:.75}
/** How long the ride stays with one vehicle. */
export const SHORTEST=70,LONGEST=170

export function score(c:Candidate,past:readonly Told[]){
  if(c.left<SHORTEST+20)return 0
  let value=appeal[c.vehicle]*(.35+.65*c.open)
  if(c.bridge<80)value*=1.9
  if(c.centre<2200)value*=1.45
  else if(c.centre>7000)value*=.7
  past.slice(-6).reverse().forEach((told,ago)=>{
    const fade=1-ago/7
    if(told.line===c.line)value*=1-.92*fade
    if(told.vehicle===c.vehicle)value*=1-(c.vehicle==='tram'?.3:.6)*fade
  })
  return value
}
/** A lucky draw, in which good choices have more tickets. */
export function choose<C extends Candidate>(candidates:readonly C[],past:readonly Told[],random:Random):C|undefined{
  const rows=candidates.map(c=>({c,w:score(c,past)**2})),sum=rows.reduce((n,{w})=>n+w,0)
  if(!sum)return
  let at=random()*sum
  for(const {c,w} of rows)if((at-=w)<0)return c
  return rows.findLast(({w})=>w>0)?.c
}

export type Weather='clear'|'clouds'|'overcast'|'mist'|'rain'|'snow'
export interface Moment {
  /** The clock of the service week. */
  time:number
  weather:Weather
}
const DAY=86400
/** Hours that are worth a visit, by season: low sun, blue dusk and lit windows. */
const hours:Record<string,readonly number[]>={
  winter:[9.6,11.5,14.6,15.6,17,19.5],spring:[7.2,10,15,19.2,20.3,22],summer:[6.8,10,15.5,20.6,21.8,23],autumn:[8.2,11,15.5,17.6,18.6,21],
}
const skies:Record<string,readonly Weather[]>={
  winter:['clear','clouds','snow','snow','overcast','mist'],
  other:['clear','clear','clouds','clouds','rain','mist','overcast'],
}
/** Mostly the player's own hour and sky. Every few rides another one, and always when nothing runs now. */
export function moment(now:Moment,season:string,quiet:boolean,ridesSinceChange:number,random:Random):Moment{
  if(!quiet&&(ridesSinceChange<2||random()<.45))return now
  const pick=<T>(list:readonly T[])=>list[Math.min(list.length-1,Math.floor(random()*list.length))]
  const hour=pick(hours[season]??hours.summer)+random()*.4,day=Math.floor(now.time/DAY)
  return {time:day*DAY+hour*3600,weather:pick(season==='winter'?skies.winter:skies.other)}
}
