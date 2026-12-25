import {berth} from '../core/route.js'
import type {DutyRun} from './duties.js'
import {RunSection,type Timetable} from './service.js'
import {spacing} from './separation.js'

/** Whether no other tram calls at a stop of this run from its arrival until it has left at a later time. */
function stopIsFree(table:Timetable,runs:readonly DutyRun[],run:DutyRun,index:number,leave:number){
  const route=table.routes[run.key],code=berth(route,route.stops[index]),from=run.arrive[index]
  return !!code&&!runs.some(other=>{
    const {stops}=table.routes[other.key]
    return other!==run&&stops.some((stop,i)=>berth(table.routes[other.key],stop)===code&&other.arrive[i]<leave+22&&other.depart[i]>from)
  })
}

// A berth reservation orders arrivals, but a stretched last leg can already
// occupy the platform when a depot car enters service. Spend the slack clear
// of the platform and leave one more car length for the departing tram.
export function protectStarts(table:Timetable,runs:DutyRun[]){
  const launches=new Map<string,DutyRun[]>()
  for(const run of runs){
    if(run.previousId)continue
    const route=table.routes[run.key],code=berth(route,route.stops[0])
    if(!code)continue
    const list=launches.get(code)??[]
    list.push(run)
    launches.set(code,list)
  }
  for(const run of runs){
    const chart=table.charts[run.key],route=chart.route
    const code=berth(route,route.stops[route.stops.length-1])
    const starts=code&&launches.get(code)
    if(!starts||run.layover)continue
    const leg=chart.legs.at(-1),start=run.depart.at(-2),arrival=run.arrive.at(-1)
    if(!leg||start===undefined||arrival===undefined||leg.length<=2*spacing)continue
    // Whether a depot car would appear with this tram already at the platform or just short of it.
    const conflict=()=>starts.some(other=>other.start<arrival&&other.arrive[0]>start&&
      route.last-chart.sample(run,other.arrive[0]).s<spacing)
    if(!conflict())continue
    // Passengers can get off while the tram waits at the stop before, when no other tram needs that stop.
    const leave=arrival-leg.minimum,before=run.arrive.length-2
    if(before>0&&leave>start&&stopIsFree(table,runs,run,before,leave)){
      run.depart[before]=leave
      if(!conflict())continue
      run.depart[before]=start
    }
    const hold=route.last-2*spacing
    const approach=new RunSection(route,leg.start,hold)
    const exit=new RunSection(route,hold,route.last)
    const release=arrival-exit.minimum
    if(start+approach.minimum<=release)run.layover=[{leg:approach,start},{leg:exit,start:release}]
  }
}
