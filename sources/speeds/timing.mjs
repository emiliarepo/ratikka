// Read-only counterfactual. Never export the OSM scenario to the city.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {deepStrictEqual} from 'node:assert'
import {Route} from '../../web/core/route.js'
import {RunningChart} from '../../web/core/service.js'

const load=name=>JSON.parse(gunzipSync(readFileSync(new URL('../../web/city/'+name+'.rc',import.meta.url))))
const paths=load('paths'), service=load('service')
const spans=JSON.parse(readFileSync(0,'utf8'))
for(const key of ['12-0','12-1']){
  const data=paths.routes[key], trips=service.routes[key]
  const profile=field=>data.speed.map((v,i)=>{
    const s=i*data.length/(data.speed.length-1)-data.lead
    const cap=spans[key].find(row=>s>=row.start&&s<row.end)?.[field]
    return Math.min(v,cap??v)
  })
  const simulate=speed=>{
    const chart=new RunningChart(new Route(key,{...data,speed}))
    const runs=trips.map(trip=>chart.bind(trip))
    return {minimum:chart.minimum,runs}
  }
  const base=simulate(data.speed), reviewed=profile('peak'), mapped=profile('mapped')
  deepStrictEqual(reviewed,data.speed)
  deepStrictEqual(simulate(reviewed),base)
  const other=simulate(mapped)
  const shifts=other.runs.map((r,i)=>r.arrive.at(-1)-base.runs[i].arrive.at(-1))
  console.log({key,week:service.week,trips:trips.length,reviewedChanges:0,
    minimumSeconds:base.minimum,allTagsMinimumSeconds:other.minimum,
    allTagsMaxTerminalShiftSeconds:Math.max(...shifts),
    allTagsLaterTrips:shifts.filter(d=>d>.001).length})
}
