import type {Duty} from './tapiola-service.js'
import {stockGeometry} from '../../vehicles/metro-stock.js'
import {callAt,doorSeconds,dwell,handoverLeg,shift,week,type Adjustment,type MetroFrame,type MetroRoute,type MetroRun,type MetroService} from './service.js'

export interface SavedHold extends Adjustment {
  direction:0|1
  runId:string
  section?:{first:string;last:string;s:number}
}

export function isSavedHolds(value:unknown):value is SavedHold[]{
  if(!Array.isArray(value)||value.length>4096)return false
  return value.every(row=>row&&typeof row==='object'&&
    (row.direction===0||row.direction===1)&&typeof row.runId==='string'&&row.runId.length<=256&&
    Number.isInteger(row.offset)&&row.offset%week===0&&Math.abs(row.offset)<=1e7+week&&
    (row.section===undefined||row.section&&typeof row.section==='object'&&
      typeof row.section.first==='string'&&typeof row.section.last==='string'&&Number.isFinite(row.section.s))&&
    Array.isArray(row.shifts)&&row.shifts.length<=64&&row.shifts.every((n:unknown,i:number)=>
      typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1e7&&(!i||n>=row.shifts[i-1]))&&
    (row.arrived===undefined?row.parked===undefined:
      Number.isInteger(row.arrived)&&row.arrived>=0&&Number.isFinite(row.parked)))
}

export class Dispatch {
  readonly changes=new Map<MetroRun,Adjustment>()
  private readonly pending=new Set<MetroRun>()
  constructor(private readonly service?:MetroService){}

  // The train itself is not enough: dropping a hold advances the rider to
  // the unmodified timetable on the very next tick. Keep only unexpired
  // adjustments, never the thousands of scheduled runs or their closures.
  save(service:MetroService,clock:number){
    const rows:SavedHold[]=[]
    for(const [run,row] of this.changes){
      const end=Math.max(run.end+row.shifts.at(-1)!,service.tapiola?.keepUntil(run,row.offset,this.changes)??-Infinity)
      if(end+row.offset<clock)continue
      const {id:direction,stops}=service.corridors.flat().find(r=>r.runs[run.order]===run)!
      const section={first:stops[0].station,last:stops.at(-1)!.station,s:stops[0].s}
      rows.push({direction,runId:run.id,section,...row,shifts:[...row.shifts]})
    }
    return rows
  }
  load(service:MetroService,rows:SavedHold[]){
    const restored=new Map<MetroRun,Adjustment>()
    for(const {direction,runId,section,...row} of rows){
      const route=service.corridors.map(pair=>pair[direction]).find(r=>r.runs.some(run=>run.id===runId))
      if(!route)return false
      const run=route.runs.find(r=>r.id===runId),{stops}=route
      if(!run||restored.has(run))return false
      let first=0,last=stops.length-1,delta=0
      if(section){
        first=stops.findIndex(s=>s.station===section.first)
        last=stops.findIndex(s=>s.station===section.last)
        if(first<0||last<=first)return false
        delta=stops[first].s-section.s
      }else if(row.shifts.length!==stops.length+1){
        // The unmarked hold schema came from the released ten-stop
        // section. Use both old boundary IDs and its known first chainage
        // even now that either end can contain additional stops.
        if(row.shifts.length!==11)return false
        first=stops.findIndex(s=>s.station===(direction===0?'1000119':'1000108'))
        last=stops.findIndex(s=>s.station===(direction===0?'1000108':'1000119'))
        if(first<0||last-first!==9)return false
        delta=stops[first].s-(direction===0?353.788:352.955)
      }
      if(row.shifts.length!==last-first+2)return false
      // An old hold at the boundary now applies at the preceding
      // platform. An old delay carries past the former last stop.
      const shifts=[...Array<number>(first).fill(0),...row.shifts,
        ...Array<number>(stops.length-1-last).fill(row.shifts.at(-1)!)]
      // A saved pocket release remains an entry hold after adding western stops.
      if(run.first&&first===run.first)shifts.fill(row.shifts[0],0,first)
      const timing:Adjustment={offset:row.offset,shifts}
      if(row.arrived!==undefined){
        const index=row.arrived+first,stop=stops[index]
        if(index<run.first||index>run.last||index>last||!stop||row.parked===undefined||Math.abs(row.parked+delta-stop.s)>12.00001)return false
        timing.arrived=index
        timing.parked=row.parked+delta
      }
      restored.set(run,timing)
    }
    this.changes.clear()
    for(const [run,row] of restored)this.changes.set(run,row)
    return true
  }
  private entry(run:MetroRun,offset:number):Adjustment{
    const row=this.changes.get(run)
    if(row?.offset===offset)return row
    const fresh={offset,shifts:Array<number>(run.stopCount+1).fill(0)}
    this.changes.set(run,fresh)
    return fresh
  }
  private hold(run:MetroRun,offset:number,i:number,until:number){
    const planned=offset+(i<0?run.start:callAt(run,i).depart)
    const delay=until-planned
    if(delay<=shift(run,offset,i,this.changes)+1e-8)return false
    if(this.service?.tapiola)this.pending.add(run)
    const row=this.entry(run,offset)
    for(let k=i+1;k<row.shifts.length&&delay>row.shifts[k];k++)row.shifts[k]=delay
    return true
  }
  // A turnback may have left the main line while the previous through
  // train is still ahead on the extension.
  clearance(route:MetroRoute,frame:MetroFrame,clock:number){
    const {runs}=route,{run,offset}=frame
    let shared=Infinity
    const previous=this.service?.junction.get(run)?.previous
    const other=previous&&this.service?.junction.get(previous)?.route
    if(previous&&other&&other!==route){
      const i=frame.stop??frame.next
      if(route.stops[i].station===other.stops[i].station&&i>=previous.first&&i<=previous.last){
        const epoch=offset-(callAt(previous,i).depart>callAt(run,i).depart?week:0)
        if(clock<=previous.end+epoch+shift(previous,epoch,previous.last,this.changes)){
          const leader=other.sample(previous,clock,epoch,this.changes)
          const gap=leader.s-other.stops[i].s+route.stops[i].s-frame.s
          shared=Math.max(0,gap-(stockGeometry(previous.stock).length+stockGeometry(run.stock).length)/2-3)
        }
      }
    }
    let index=run.order,epoch=offset
    for(let n=1;n<runs.length;n++){
      if(!index)epoch-=week
      index=(index||runs.length)-1
      const ahead=runs[index]
      if(clock<=ahead.end+epoch+shift(ahead,epoch,ahead.last,this.changes)){
        const leader=ahead.first>0&&clock<epoch+ahead.start+shift(ahead,epoch,-1,this.changes)
          ?route.stops[ahead.first].s:route.sample(ahead,clock,epoch,this.changes).s
        const separation=(stockGeometry(ahead.stock).length+stockGeometry(run.stock).length)/2
        return Math.min(shared,Math.max(0,leader-frame.s-separation-3))
      }
      if(ahead.last>=run.last)break
    }
    return shared
  }
  // Hold a following train at the preceding platform or the route entrance.
  // Once the rear clears a platform, its previous block becomes available.
  // A second waiting train can in turn occupy the next platform upstream.
  protect(route:MetroRoute,frame:MetroFrame,clock:number,event?:'arrive'|'alight'){
    const {stops}=route
    const {run,offset}=frame
    const stop=frame.stop??frame.next
    const until=clock+(event==='alight'?dwell/2:event==='arrive'?dwell:0)
    this.hold(run,offset,stop,until)
    if(event==='alight'){
      const row=this.entry(run,offset)
      row.arrived=stop
      row.parked=frame.s
      if(stop<run.last&&frame.s<stops[stop].s){
        const {extra}=handoverLeg(run,stops,stop,frame.s)
        this.hold(run,offset,stop+1,offset+callAt(run,stop+1).depart+row.shifts[stop+1]+extra)
      }
    }
    const following=route.runs[(run.order+1)%route.runs.length]
    const separation=(stockGeometry(following.stock).length+stockGeometry(run.stock).length)/2
    const first=stops.findIndex(p=>frame.s<p.s+separation+3)
    if(first>=0)this.followers(route,run,offset,first,event!=='alight'?clock:undefined)
    this.release()
  }
  waitForCab(duty:Duty,offset:number,clock:number){
    const pocket=this.service?.tapiola
    if(pocket&&this.hold(duty.output,offset,-1,clock+pocket.returnSeconds))this.release()
  }
  private release(){
    const service=this.service,pocket=service?.tapiola
    if(!pocket||!this.pending.size)return
    const hold=this.hold.bind(this)
    for(const train of this.pending){
      this.pending.delete(train)
      const epoch=this.changes.get(train)!.offset
      pocket.reserve(train,epoch,this.changes,hold)
      const line=service.corridors.flat().find(r=>r.runs[train.order]===train)!
      this.followers(line,train,epoch,0)
      const next=service.junction.get(train)?.next
      const other=next&&service.junction.get(next)?.route
      if(!next||!other||other===line)continue
      for(let i=Math.max(train.first,next.first);i<=Math.min(train.last,next.last);i++){
        if(line.stops[i].station!==other.stops[i].station)continue
        const delay=shift(train,epoch,i,this.changes)
        if(!delay)continue
        const depart=callAt(train,i).depart
        const cycle=epoch+(callAt(next,i).depart<depart?week:0)
        this.hold(next,cycle,i===next.first?-1:i-1,epoch+depart+delay+(i?0:other.restartExtra))
      }
    }
  }
  private followers(route:MetroRoute,run:MetroRun,offset:number,first:number,clock?:number){
    const {runs}=route
    let index=run.order
    for(let count=0;count<runs.length-1;count++){
      const nextIndex=(index+1)%runs.length
      const next=runs[nextIndex],nextOffset=offset+(nextIndex?0:week)
      let held=false
      for(let i=Math.max(first,run.first);i<=run.last;i++){
        const late=shift(run,offset,i,this.changes)
        const guard=clock!==undefined&&i===first
        if(!guard&&!late)continue
        const departure=callAt(run,i).depart+offset+late
        const clear=guard&&clock!==undefined?Math.max(departure,clock+doorSeconds+1):departure
        // A train queued at the mouth starts from rest rather than entering at line speed.
        let follower=next
        while(i<follower.first||i>follower.last)follower=runs[(follower.order+1)%runs.length]
        const epoch=offset+(follower.order<=index?week:0)
        const entry=i===follower.first
        if(entry&&clear<=follower.start+epoch)continue
        if(this.hold(follower,epoch,entry?-1:i-1,clear+(i?0:route.restartExtra))&&follower===next)held=true
      }
      if(!held)break
      clock=undefined
      run=next;index=nextIndex;offset=nextOffset
      first=Math.max(0,first-1)
    }
  }
}
