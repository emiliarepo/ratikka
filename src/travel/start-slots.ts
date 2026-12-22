import {berth} from '../core/route.js'
import type {DutyRun} from './duties.js'
import {RunSection,type Timetable} from './service.js'
import {spacing} from './separation.js'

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
    if(!starts.some(other=>other.start<arrival&&other.arrive[0]>start&&
      route.last-chart.sample(run,other.arrive[0]).s<spacing))continue
    const hold=route.last-2*spacing
    const approach=new RunSection(route,leg.start,hold)
    const exit=new RunSection(route,hold,route.last)
    const release=arrival-exit.minimum
    if(start+approach.minimum<=release)run.layover=[{leg:approach,start},{leg:exit,start:release}]
  }
}
