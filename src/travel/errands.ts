import {clock,type Routes} from '../core/route.js'
import {stopPoint} from './session.js'

const deliveries=[
  {key:'2-0',from:'Olympiaterminaali',to:'Ylioppilastalo',item:'Sheet music',minutes:22,thanks:'Just in time. The oboe was starting to tune.',late:'We had to start without the violins.'},
  {key:'7-0',from:'Länsiterminaali 2',to:'Hakaniemi',item:'Cinnamon buns',minutes:35,thanks:'Still warm. You took the shortcut.',late:'We’ve already had our coffee.'},
  {key:'8-0',from:'Ooppera',to:'Sörnäinen (M)',item:'Spare keys',minutes:20,thanks:'Right on time. There’s already a queue of one.',late:'I had to call a locksmith.'},
] as const

export function errands(routes:Routes){
  return deliveries.flatMap(spec=>{
    const route=routes[spec.key]
    if(!route)return []
    const index=route.stops.findIndex(s=>s.name===spec.from),end=route.stops.findIndex(s=>s.name===spec.to)
    if(index<0||end<=index)return []
    return [{...spec,index,target:stopPoint(route,end)}]
  })
}
type Delivery=ReturnType<typeof errands>[number]

export class Errand{
  readonly time=12*3600
  readonly deadline:number
  report=''
  constructor(readonly task:Delivery){
    this.deadline=this.time+task.minutes*60
  }
  get status(){
    return this.report||this.task.item+' → '+this.task.to+' by '+clock(this.deadline)
  }
  check(now:number,walker?:{x:number;y:number;z:number}|null){
    if(this.report)return
    const {target,thanks,late}=this.task
    if(now>this.deadline)this.report='Late · '+late
    else if(walker&&Math.hypot(walker.x-target.x,walker.z-target.z)<6&&Math.abs(walker.y-target.y)<2.5)
      this.report='Delivered at '+clock(now)+' · '+thanks
  }
}
