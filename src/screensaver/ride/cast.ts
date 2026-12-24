import type {Stretch} from './sights.js'

/** Chooses the next vehicle and moment, so that an evening of it is beautiful and has variety. */
export type Vehicle='tram'|'old tram'|'pub tram'|'train'|'metro'
export interface Candidate extends Stretch {
  id:string
  line:string
  vehicle:Vehicle
}
export interface Told {line:string;vehicle:Vehicle;place:string}
export type Random=()=>number

const appeal:Record<Vehicle,number>={tram:1,'old tram':1.15,'pub tram':2,train:.9,metro:.9}

export function score(c:Candidate,past:readonly Told[]){
  let value=appeal[c.vehicle]*c.beauty**2
  past.slice(-6).reverse().forEach((told,ago)=>{
    const fade=1-ago/7
    if(told.line===c.line)value*=1-.92*fade
    if(told.place===c.place)value*=1-.85*fade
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

const DAY=86400
/** The city is at its best when the sun has just set. A ride shortly before it moves on to it. `height` is that of the sun. */
export function dusk(time:number,height:(hour:number)=>number){
  if(height(time/3600%24)<0)return time
  for(let wait=60;wait<=1500;wait+=60)if(height((time+wait)/3600%24)<-.02)return time+wait
  return time
}
/** Hours that are worth a visit, by season: low sun, blue dusk and lit windows. */
const hours:Record<string,readonly number[]>={
  winter:[9.6,11.5,14.6,15.6,17,19.5],spring:[7.2,10,15,19.2,20.3,22],summer:[6.8,10,15.5,20.6,21.8,23],autumn:[8.2,11,15.5,17.6,18.6,21],
}
/** The player's light stays. Only at night, when nothing runs, the ride goes to an hour with trams. */
export function moment(now:number,season:string,quiet:boolean,random:Random){
  if(!quiet)return now
  const list=hours[season]??hours.summer,hour=list[Math.min(list.length-1,Math.floor(random()*list.length))]+random()*.4
  return Math.floor(now/DAY)*DAY+hour*3600
}
