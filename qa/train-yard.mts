// The terminus and the two-way stretch of qa/models/TrainYard.tla as routes of the game, and the answers of
// separation.ts for every pair of places in them.
//   node qa/train-yard.mjs [SEPARATION_JS] > CodeRules.tla
import {pathToFileURL,fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {routesFrom,type Point} from '../web/core/route.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {crossingsFrom,type Meet} from '../web/travel/trains.js'
import type * as Rules from '../web/travel/separation.js'

export const LENGTH=3000
/** From the buffers: the end of the platform's own track, and the end of the switches. */
const LEAD=400,LADDER=1000
export const tracks=[1,2,3] as const
/** The ways in. The last one belongs to another line, and ends on track 1 too. */
export const ways=[1,2,3,4] as const
export const trackOf=(way:number)=>way===4?1:way
const count=LENGTH/2+1
const platform=(k:number)=>k===3?-20:k*10
// Trains come in at x 0 and leave at x 5. Track 3 parts from the way in before the way out crosses it.
const way=(k:number,line:number)=>Array.from({length:count},(_,i):Point=>{
  const s=i*2,t=Math.min(1,Math.max(0,(s-LEAD)/(LADDER-LEAD)))
  return [platform(trackOf(k))+(line-platform(trackOf(k)))*t,0,-s]
})
const stop=(name:string,platform:string,s:number)=>({name,platform,s,side:1,code:'H1'})
const line={vehicle:'sm5',line:'K',length:LENGTH,first:42,last:LENGTH-42,speed:Array<number>(count).fill(50)}
export const keys={in:(k:number)=>`${k}-1`,out:(k:number)=>`${k}-0`}
const TWO:Meet=['east','west',1400,1600,1400,1600]
const crosses=(into:number,out:number)=>into!==3||out===3
const along=(x:number,back=false)=>{
  const points=Array.from({length:count},(_,i):Point=>[x,0,-i*2-9000])
  return back?points.reverse():points
}
export const routes=routesFrom({version:1,routes:{
  ...Object.fromEntries(ways.map(k=>[keys.in(k),
    {...line,destination:'Helsinki',points:way(k,k===4?40:0).reverse(),stops:[stop('Malmi','9',42),stop('Helsinki',String(trackOf(k)),LENGTH-42)]}])),
  ...Object.fromEntries(tracks.map(k=>[keys.out(k),
    {...line,destination:'Malmi',points:way(k,5),stops:[stop('Helsinki',String(k),42),stop('Malmi','8',LENGTH-42)]}])),
  east:{...line,destination:'Oulu',points:along(200),stops:[stop('Turku','1',42),stop('Oulu','1',LENGTH-42)]},
  west:{...line,destination:'Turku',points:along(200,true),stops:[stop('Oulu','2',42),stop('Turku','2',LENGTH-42)]}
}})
const pairs=tracks.flatMap(a=>tracks.filter(b=>b>a).map(b=>[a,b] as const))
const same=(owner:string,other:string,from:number,to:number)=>({owner,other,knots:[[from,from],[to,to]]})
export const sharing=createSharing({version:1,spans:pairs.flatMap(([a,b])=>[
  same(keys.in(a),keys.in(b),0,b===3?LENGTH-LADDER:LENGTH-LEAD+50),same(keys.out(a),keys.out(b),LADDER,LENGTH)])},routes)
export const meets:Meet[]=[TWO,...tracks.flatMap(j=>ways.flatMap((k):Meet[]=>[
  ...j===trackOf(k)?[[keys.out(j),keys.in(k),0,LEAD,LENGTH-LEAD,LENGTH] satisfies Meet]:[],
  ...crosses(k,j)?[[keys.out(j),keys.in(k),LEAD,LADDER,LENGTH-LADDER,LENGTH-LEAD] satisfies Meet]:[]])),
  // Way in 4 crosses those to tracks 2 and 3 before the last switches, and meets the one to track 1 only there.
  ...tracks.slice(1).map((k):Meet=>[keys.in(k),keys.in(4),LENGTH-LADDER,LENGTH-LEAD,LENGTH-LADDER,LENGTH-LEAD])]
export const crossings=crossingsFrom(meets)

// The places of the model, in metres along a route. A train is before the switches when it stops 10 m short.
const places={in:[1800,1930,2400,2530,2600,2958],out:[42,330,420,1130,1300],line:[1200,1330,1500,1720,1850]}
const model=[...ways.map(k=>({name:`<<"in", ${k}>>`,key:keys.in(k),at:places.in,yard:true})),
  ...tracks.map(k=>({name:`<<"out", ${k}>>`,key:keys.out(k),at:places.out,yard:true})),
  ...['east','west'].map(key=>({name:`<<"${key}", 0>>`,key,at:places.line,yard:false}))]

/** Which trains keep which others from their next place, as TLA+ sets. */
export function codeRules({clearOfSwitches,dutyDistance,occupied,spacingTo}:Pick<typeof Rules,'clearOfSwitches'|'dutyDistance'|'occupied'|'spacingTo'>){
  const table={routes,sharing,crossings,charts:{},byId:new Map<string,never>(),at:()=>[]}
  const car=(key:string,s:number,uid:string)=>({key,s,uid,speed:0,run:{live:true}})
  const blocks:string[]=[],starts:string[]=[]
  for(const r of model)for(const q of model)if(r.yard===q.yard)for(const [j,t] of q.at.entries()){
    const other=car(q.key,t,'b')
    for(const [i,s] of r.at.slice(0,-1).entries()){
      const own=car(r.key,s,'a'),d=dutyDistance(table,own,other)
      const room=clearOfSwitches(table,own,d<0?Infinity:Math.max(0,d-spacingTo(routes,own,other)))
      if(room<r.at[i+1]-s)blocks.push(`<<${r.name}, ${i+1}, ${q.name}, ${j+1}>>`)
    }
    // The rule only reads where a new train stands.
    if(r.yard&&r.at===places.out&&occupied(table,car(r.key,42,'a') as Rules.TrafficEntry,other,new Map()))
      starts.push(`<<${r.key[0]}, ${q.name}, ${j+1}>>`)
  }
  return `---- MODULE CodeRules ----\nCodeBlocks == {${blocks.join(',\n  ')}}\nCodeStarts == {${starts.join(',\n  ')}}\n====\n`
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const from=process.argv[2]??fileURLToPath(new URL('../web/travel/separation.js',import.meta.url))
  process.stdout.write(codeRules(await import(pathToFileURL(resolve(from)).href) as typeof Rules))
}
