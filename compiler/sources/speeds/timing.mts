// Read-only counterfactual. Never export the OSM scenario to the city.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {deepStrictEqual} from 'node:assert'
type Input=Record<string,unknown>
type RouteData=Input & {length:number,lead?:number,speed:number[]}
type SpeedField='peak'|'mapped'
type Span={start:number,end:number,peak?:number|null,mapped?:number|null}
type RouteModule={Route:new(key:string,data:RouteData)=>object}
type ServiceModule={RunningChart:new(route:object)=>{minimum:number,bind(trip:unknown):{arrive:number[]}}}

function record(value:unknown,label:string):Input{
  if(typeof value!=='object'||value===null||Array.isArray(value))throw Error('Invalid '+label)
  return value as Input
}

function routeData(value:unknown,key:string):RouteData{
  const data=record(value,key)
  const {length,lead,speed}=data
  if(typeof length!=='number'||(lead!==undefined&&typeof lead!=='number')||
     !Array.isArray(speed)||!speed.every((limit:unknown)=>typeof limit==='number'))
    throw Error('Invalid route speed data for '+key)
  return {...data,length,lead,speed}
}

function speedSpans(value:unknown,key:string):Span[]{
  if(!Array.isArray(value))throw Error('Invalid speed spans for '+key)
  return value.map((row:unknown)=>{
    const {start,end,peak,mapped}=record(row,'speed span')
    if(typeof start!=='number'||typeof end!=='number'||
       (peak!=null&&typeof peak!=='number')||(mapped!=null&&typeof mapped!=='number'))
      throw Error('Invalid speed span for '+key)
    return {start,end,peak:peak==null?undefined:peak,mapped:mapped==null?undefined:mapped}
  })
}

// These are the already-compiled game modules relative to the emitted CLI.
async function core<T>(file:string,entry:string):Promise<T>{
  const module=record(await import(new URL('../../../web/'+file,import.meta.url).href),file)
  if(typeof module[entry]!=='function')throw Error('Missing '+entry+' in '+file)
  return module as T
}

const {Route}=await core<RouteModule>('core/route.js','Route')
const {RunningChart}=await core<ServiceModule>('travel/service.js','RunningChart')
const load=(name:string)=>record(JSON.parse(gunzipSync(readFileSync(new URL('../../../web/city/'+name+'.rc',import.meta.url))).toString('utf8')),name+'.rc')
const paths=record(load('paths').routes,'paths routes')
const service=load('service'), services=record(service.routes,'service routes')
const spans=record(JSON.parse(readFileSync(0,'utf8')),'speed report')
for(const key of ['12-0','12-1']){
  const data=routeData(paths[key],key),trips=services[key],rows=speedSpans(spans[key],key)
  if(!Array.isArray(trips))throw Error('Invalid trips for '+key)
  const profile=(field:SpeedField)=>data.speed.map((v,i)=>{
    const s=i*data.length/(data.speed.length-1)-(data.lead??NaN)
    const cap=rows.find(row=>s>=row.start&&s<row.end)?.[field]
    return Math.min(v,cap??v)
  })
  const simulate=(speed:number[])=>{
    const chart=new RunningChart(new Route(key,{...data,speed}))
    const runs=trips.map((trip:unknown)=>chart.bind(trip))
    return {minimum:chart.minimum,runs}
  }
  const base=simulate(data.speed), reviewed=profile('peak'), mapped=profile('mapped')
  deepStrictEqual(reviewed,data.speed)
  deepStrictEqual(simulate(reviewed),base)
  const other=simulate(mapped)
  const shifts=other.runs.map((r,i)=>(r.arrive.at(-1)??NaN)-(base.runs[i].arrive.at(-1)??NaN))
  console.log({key,week:service.week,trips:trips.length,reviewedChanges:0,
    minimumSeconds:base.minimum,allTagsMinimumSeconds:other.minimum,
    allTagsMaxTerminalShiftSeconds:Math.max(...shifts),
    allTagsLaterTrips:shifts.filter(d=>d>.001).length})
}
