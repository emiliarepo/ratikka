// Runs the trains of a city beside the real ones for a while, and says how far apart they are.
//   node qa/live-trains.mjs CITY [MINUTES]
// It asks Fintraffic as the game does: once a minute for trips and four times an hour for carriages.
import {setTimeout as wait} from 'node:timers/promises'
import {assertPaths,routesFrom,wholeRoutes} from '../web/core/route.js'
import {record} from '../web/core/rc.js'
import {DutyTable,surfaceRoutes} from '../web/travel/duties.js'
import {LiveService} from '../web/travel/live-service.js'
import {stationCodes} from '../web/travel/live-stations.js'
import {LiveTrains,clockAt,type LiveTrip} from '../web/travel/live-trains.js'
import {Separation} from '../web/travel/separation.js'
import {helsinkiTime} from '../web/travel/session.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {readRC} from './ajot.mjs'

const [dir='web/city',minutes='60']=process.argv.slice(2)
const paths:unknown=wholeRoutes(readRC(dir,'paths'))
assertPaths(paths)
const sharing=record(paths)?paths.sharing:undefined
const routes=surfaceRoutes(routesFrom(paths),paths.turns)
const table=new DutyTable(routes,readRC(dir,'timetable'),paths.turns,...record(sharing)?[sharing.meets,sharing.opposed]:[])
table.sharing=createSharing(sharing,routes)
const agent={'User-Agent':'model-reference/1.0'}
const source=new LiveTrains((url,init)=>fetch(url,{...init,headers:{...agent,...init?.headers as Record<string,string>|undefined}}))
const service=new LiveService(table,stationCodes),begin=helsinkiTime(),started=Date.now()
const traffic=new Separation(table,begin)
/** When our trains came to each stop, by line or number and station. */
const ours:{line:string,code:string,at:number,uid:string}[]=[],seen=new Set<string>()
const trips=new Map<string,LiveTrip>()
for(;Date.now()-started<Number(minutes)*60e3;await wait(2000)){
  const clock=begin+(Date.now()-started)/1e3,now=source.through('PSL',clock)
  service.update(clock,now,{seen:()=>false,own:()=>false,
    local:uid=>(traffic.held.get(uid)??traffic.staged.get(uid))?.local,carriages:source.carriages(clock)})
  for(const trip of now??[])trips.set(trip.number+'/'+trip.scheduled.departures[0],trip)
  for(const {key,run,stop} of traffic.at(clock)){
    const route=routes[key],id=run.uid+'/'+stop
    if(route.vehicle!=='sm5'||stop<1||seen.has(id))continue
    seen.add(id)
    const code=stationCodes[route.stops[stop].name??'']
    // The first minutes only show where the trains were when we began.
    if(code&&clock-begin>120)ours.push({line:route.far?run.trip.trip_id.replace('live-',''):route.line??'',code,at:clock,uid:run.uid})
  }
}
const gaps=ours.flatMap(({line,code,at,uid})=>{
  const real=[...trips.values()].filter(t=>line===(t.line||String(t.number))&&!t.cancelled).flatMap(t=>t.stations.flatMap((s,i)=>
    s===code?[clockAt(t.expected.arrivals[i],at)]:[]))
  return real.length?[{uid,code,gap:Math.round(at-real.reduce((a,b)=>Math.abs(b-at)<Math.abs(a-at)?b:a))}]:[{uid,code,gap:Infinity}]
}).sort((a,b)=>Math.abs(a.gap)-Math.abs(b.gap))
const at=(share:number)=>gaps.length?Math.abs(gaps[Math.min(gaps.length-1,Math.floor(gaps.length*share))].gap):NaN
console.log(gaps.length+' arrivals beside '+trips.size+' real trips. Seconds apart: median '+at(.5)+', nine in ten within '+at(.9))
for(const {uid,code,gap} of gaps.slice(-10))console.log(code,uid,gap)
