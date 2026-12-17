import {M300_LENGTH} from './m300/index.js'
import {doorSeconds,dwell,handoverLeg,shift,week,type Adjustment,type MetroFrame,type MetroRoute,type MetroRun} from './service.js'

export class Dispatch {
  readonly changes=new Map<MetroRun,Adjustment>()

  private entry(run:MetroRun,offset:number):Adjustment{
    const row=this.changes.get(run)
    if(row?.offset===offset)return row
    const fresh={offset,shifts:Array<number>(run.calls.length+1).fill(0)}
    this.changes.set(run,fresh)
    return fresh
  }
  private hold(run:MetroRun,offset:number,i:number,until:number){
    const planned=offset+(i<0?run.start:run.calls[i].depart)
    const delay=until-planned
    if(delay<=0||delay<=shift(run,offset,i,this.changes))return false
    const row=this.entry(run,offset)
    for(let k=i+1;k<row.shifts.length&&delay>row.shifts[k];k++)row.shifts[k]=delay
    return true
  }
  // Hold a following train at the preceding platform or the route entrance.
  // Once the rear clears a platform, its previous block becomes available.
  // A second waiting train can in turn occupy the next platform upstream.
  protect(route:MetroRoute,frame:MetroFrame,clock:number,event?:'arrive'|'alight'){
    const {stops,runs}=route
    let {run,offset}=frame
    const stop=frame.stop??frame.next
    const until=clock+(event==='alight'?dwell/2:event==='arrive'?dwell:0)
    this.hold(run,offset,stop,until)
    if(event==='alight'){
      const row=this.entry(run,offset)
      row.arrived=stop
      row.parked=frame.s
      if(stop+1<stops.length&&frame.s<stops[stop].s){
        const {extra}=handoverLeg(run,stops,stop,frame.s)
        this.hold(run,offset,stop+1,offset+run.calls[stop+1].depart+row.shifts[stop+1]+extra)
      }
    }
    let first=stops.findIndex(p=>frame.s<p.s+M300_LENGTH+3)
    if(first<0)return
    let index=run.order
    let driver=true
    for(let count=0;count<runs.length-1;count++){
      const nextIndex=(index+1)%runs.length
      const next=runs[nextIndex],nextOffset=offset+(nextIndex?0:week)
      let held=false
      for(let i=first;i<stops.length;i++){
        const late=shift(run,offset,i,this.changes)
        const guard=driver&&event!=='alight'&&i===first
        if(!guard&&!late)continue
        const departure=run.calls[i].depart+offset+late
        const clear=guard?Math.max(departure,clock+doorSeconds+1):departure
        // A train queued at the mouth starts from rest rather than entering at line speed.
        if(!i&&clear<=next.start+nextOffset)continue
        if(this.hold(next,nextOffset,i-1,clear+(i?0:route.restartExtra)))held=true
      }
      if(!held)break
      driver=false
      run=next;index=nextIndex;offset=nextOffset
      first=Math.max(0,first-1)
    }
  }
}
