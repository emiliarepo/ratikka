import type {HeldEntry,SavedCar,Separation,TrafficEntry,TrafficTable} from './separation.js'

/** The vehicles around a paused trip as they would go on, for the map. The trip itself stays where it is.
 *  Late vehicles keep their delay. Real train times are already in the timetable, and nobody changes them during a pause. */
export class Onward{
  private readonly late:readonly HeldEntry[]
  private readonly hidden:ReadonlySet<string>
  private readonly saved:readonly SavedCar[]
  /** `hidden` are vehicles that the map leaves out, such as the player's own. */
  constructor(private readonly table:TrafficTable,private readonly paused:number,
      separation:Pick<Separation,'held'|'staged'|'save'>,hidden:readonly (string|null)[]=[]){
    this.late=[...separation.held.values()].filter(e=>!e.run.work&&!hidden.includes(e.uid))
    this.hidden=new Set([...hidden.filter(uid=>uid!==null),...separation.held.keys(),...separation.staged.keys()])
    this.saved=separation.save()
  }
  private go(e:HeldEntry,clock:number):TrafficEntry|undefined{
    const {table}=this,local=e.local+clock-this.paused,run=table.current?.(e.run,local)??e.run
    const now=table.charts[run.key].sample(run,local)
    return now.active?{...e,...now,run,key:run.key,flip:run.flip,local}:undefined
  }
  at(clock:number):TrafficEntry[]{
    return [...this.table.at(clock).filter(e=>!this.hidden.has((e as TrafficEntry).uid)),
      ...this.late.flatMap(e=>this.go(e,clock)??[])]
  }
  /** What a trip that starts at this moment needs to find the late vehicles where the map shows them. */
  queue(clock:number):SavedCar[]{
    const passed=clock-this.paused
    if(!passed)return [...this.saved]
    return this.late.flatMap(e=>{
      const now=this.go(e,clock)
      return now?[{id:now.run.uid,offset:now.offset,local:now.local!,speed:now.speed}]:[]
    })
  }
}
