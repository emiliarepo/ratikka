import {pocketRails} from '../../stations/tunnel/alignment.js'
import {follow} from '../../stations/rail/turnouts.js'
import type {M300Pose} from '../../vehicles/m300/index.js'
import {callAt,dwell,shift,type Adjustments,type MetroFrame,type MetroRoute,type MetroRun} from './service.js'
export type PocketPoint=[number,number,number,number]
export interface TapiolaPocket{
  west:PocketPoint[]
  east:PocketPoint[]
  westHold:number
  eastHold:number
  eastRelease:number
}

export function readPocket(value:unknown):TapiolaPocket{
  if(!value||typeof value!=='object')throw Error('Missing private turnback')
  const x=value as Record<string,unknown>
  function axis(v:unknown):PocketPoint[]{
    if(!Array.isArray(v)||v.length<400||v.length>660)throw Error('Invalid private pocket axis')
    let last=-1
    let prev:PocketPoint|undefined
    for(const row of v){
      if(!Array.isArray(row)||row.length!==4||!row.every(Number.isFinite)||row[0]<=last||
        (prev&&(row[0]-last>1.1||Math.abs(row[2]-prev[2])>.0102)))throw Error('Invalid pocket sample')
      last=row[0]
      prev=row as PocketPoint
    }
    if(v[0][0]!==0||last<=400||last>500)throw Error('Invalid pocket length')
    return v
  }
  const west=axis(x.west),east=axis(x.east)
  if(x.schema!==1||x.approval!=='local-simulation-only'||x.surveyed!==false||
     x.westHold!==263.05||x.eastHold!==140||x.eastRelease!==185||
     west.at(-1)!.some((v,i)=>i>0&&Math.abs(v-east[0][i])>.001))throw Error('Invalid private pocket joins or holds')
  return {west,east,westHold:x.westHold,eastHold:x.eastHold,eastRelease:x.eastRelease}
}
type Main={points:PocketPoint[],stops:{station:string,s:number}[]}
/** Where a pocket track shares its sleepers with a running track, both lie level. The heights part beyond that. */
export function levelPocket(pocket:TapiolaPocket,[out,into]:readonly Main[]):TapiolaPocket{
  function level(rows:readonly PocketPoint[],{points,stops}:Main){
    const s=stops.find(stop=>stop.station==='2000103')?.s
    if(s===undefined)return rows
    const near=points.filter(p=>Math.abs(p[0]-s)<500),on=follow({p:near.map(([,x,y,z])=>[x,y,z]),s:near.map(p=>p[0])},s)
    let apart=false
    return rows.map((row):PocketPoint=>{
      if(apart)return row
      const {y,h}=on(row[1],row[3]),t=Math.max(0,Math.min(1,(Math.abs(y)-2.7)/8))
      apart=t===1
      return [row[0],row[1],h+(row[2]-h)*t*t*(3-2*t),row[3]]
    })
  }
  return {...pocket,west:[...level(pocket.west,into)],east:[...level(pocket.east.toReversed(),out)].reverse()}
}
type Flight=(length:number,seconds:number,limit:number)=>(t:number)=>{s:number;speed:number}
function motion(fit:Flight,start:number,end:number){
  const maxSpeed=14,acceleration=1.2,length=end-start
  const peak=Math.min(maxSpeed,Math.sqrt(length*acceleration))
  const seconds=Math.ceil(length/peak+peak/acceleration)
  const travel=fit(length,seconds,maxSpeed)
  return {seconds,sample(t:number){const a=travel(t);return {s:start+a.s,speed:a.speed}}}
}
export interface PocketFrame extends MetroFrame {
  path:{pose(s:number):M300Pose}
}
export interface Duty {
  id:string
  input:MetroRun
  output:MetroRun
  times:[number,number,number,number]
  end:number
}

export function tapiolaService(pocket:TapiolaPocket,routes:MetroRoute[],fit:Flight,week:number){
  const {approach,departure}=pocketRails(pocket)
  const west={end:approach.end,pose:approach.railPose},east={end:departure.end,pose:departure.railPose}
  const [outbound,inbound]=routes
  const start=outbound.tapiola,last=inbound.tapiola
  const e0=outbound.pose(outbound.stops[start].s),w0=inbound.pose(inbound.stops[last].s)
  function match(a:M300Pose,b:M300Pose){
    return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.007&&a.tx*b.tx+a.tz*b.tz>.999
  }
  if(!match(e0,east.pose(east.end))||!match(w0,west.pose(0)))throw Error('Private siding not aligned with the actual berth')
  const motions=[
    motion(fit,0,pocket.westHold),motion(fit,pocket.westHold,west.end),
    motion(fit,0,pocket.eastHold),motion(fit,pocket.eastHold,east.end),
  ] as const
  const [first,into,back,merge]=motions.map(v=>v.seconds)
  let release=0
  while(release<merge&&motions[3].sample(release).s<pocket.eastRelease)release++
  const inputs=inbound.runs.filter(r=>r.trip.tapiolaCall==='drop-off only')
  const outputs=outbound.runs.filter(r=>r.trip.tapiolaCall==='pick-up only')
  if(!inputs.length||inputs.length!==outputs.length)throw Error('Unmatched private M2 turning workings')
  let entry=-Infinity,pivot=-Infinity,previous=-Infinity,clearMain=-Infinity
  const ids=new Map<MetroRun,string>()
  const duties=inputs.map((input,i):Duty=>{
    const output=outputs[i],depart=input.calls.at(-1)!.depart,berth=output.calls[0].arrive
    const toWait=depart,toPivot=Math.max(toWait+first,pivot),toBerth=berth-merge
    const fromPivot=Math.max(toBerth-back,toPivot+into+35,previous)
    if(toWait<entry||fromPivot+back>toBerth||toBerth<clearMain)
      throw Error('Insufficient private M2 pocket capacity '+input.id+' '+JSON.stringify({toWait,toPivot,fromPivot,toBerth,entry,pivot,previous,clearMain,cabReady:toPivot+into+35}))
    entry=toPivot+into
    pivot=toBerth+release
    previous=berth
    clearMain=output.calls[0].depart+30
    const id=input.id
    ids.set(input,id);ids.set(output,id)
    return {id,input,output,times:[toWait,toPivot,fromPivot,toBerth],end:berth}
  })
  for(const [d,route] of routes.entries()){
    const through=route.runs.filter(r=>r.trip.tapiolaCall==='through')
    for(const duty of duties){
      const lock=d===0?[duty.times[3],duty.output.calls[0].depart+30]:[duty.times[0],duty.times[0]+first]
      if(through.some(r=>{
        const call=callAt(r,route.tapiola)
        for(let o=-week;o<=week;o+=week)if(lock[0]<o+call.depart+60&&o+call.arrive-60<lock[1])return true
        return false
      }))throw Error('Private M2 turnback conflicts with the fitted through service')
    }
  }
  if(duties[0].times[0]+week<=clearMain)throw Error('Private M2 turnback conflicts across service weeks')

  const indexes=new Map<MetroRun,number>()
  for(const [i,d] of duties.entries()){
    indexes.set(d.input,i)
    indexes.set(d.output,i)
  }
  const endTime=(d:Duty,offset:number,changes?:Adjustments)=>d.end+shift(d.output,offset,-1,changes)
  function timing(d:Duty,offset:number,changes?:Adjustments):Duty{
    if(!changes?.size)return d
    const n=indexes.get(d.input)!
    const prior=duties[(n||duties.length)-1]
    const released=endTime(prior,n?offset:offset-week,changes)-(n?0:week)-merge+release
    const depart=d.input.end+shift(d.input,offset,last,changes)
    const end=endTime(d,offset,changes)
    return {...d,times:[depart,Math.max(depart+first,released),end-merge-back,end-merge],end}
  }

  type Hold=(run:MetroRun,offset:number,index:number,until:number)=>void
  const positions=new Map(routes.flatMap(route=>route.runs.map((r,i)=>[r,{route,i}] as const)))
  function reserve(run:MetroRun,offset:number,changes:Adjustments,hold:Hold){
    const {route,i}=positions.get(run)!,westbound=route===inbound,stop=route.tapiola
    const next=route.runs[(i+1)%route.runs.length],epoch=i+1<route.runs.length?offset:offset+week
    const depart=callAt(run,stop).depart+offset+shift(run,offset,stop,changes)
    const gap=callAt(next,stop).depart+epoch-callAt(run,stop).depart-offset
    const guard=westbound?(ids.has(run)?first+60+dwell:60):ids.has(next)?60+merge+dwell:30+60+dwell
    const wait=depart+Math.min(gap,guard)-callAt(next,stop).depart
    const before=stop===next.first?-1:stop-1
    hold(next,epoch,before,wait+(before<0?next.start:callAt(next,before).depart))

    const n=indexes.get(run)
    if(n===undefined)return
    const d=timing(duties[n],offset,changes)
    hold(d.output,offset,-1,offset+d.times[1]+into+35+back+merge)
    const after=duties[(n+1)%duties.length],cycle=n+1===duties.length?offset+week:offset
    hold(after.input,cycle,last-1,offset+d.times[1]+into+after.input.calls[last-1].depart-after.input.end)
    const following=timing(after,cycle,changes)
    hold(after.output,cycle,-1,Math.max(offset+d.end+back+merge,cycle+following.times[1]+into+35+back+merge))
  }
  const atPivot=(d:Duty,t:number)=>t>=d.times[1]+into&&t<=d.times[2]
  function frame(d:Duty,t:number,offset:number,cab?:0|1):PocketFrame{
    let phase=3
    while(phase>0&&d.times[phase]>t)phase--
    if(cab!==undefined&&atPivot(d,t))phase=cab===0?2:1
    const {s,speed}=motions[phase].sample(t-d.times[phase])
    return {run:phase<2?d.input:d.output,offset,s,speed,doors:0,next:-1,path:phase<2?west:east}
  }

  function frames(clock:number,direction:0|1,changes?:Adjustments):PocketFrame[]{
    const rows:PocketFrame[]=[]
    const cycle=Math.floor(clock/week)*week
    for(const offset of [cycle-week,cycle,cycle+week]){
      const t=clock-offset
      let lo=0,hi=duties.length
      // End times are increasing; overlapping work is allowed only at
      // the physically separated off-main holds validated by compiler QA.
      while(lo<hi){
        const m=(lo+hi)>>1
        if(endTime(duties[m],offset,changes)<=t)lo=m+1
        else hi=m
      }
      while(lo<duties.length&&duties[lo].times[0]<=t){
        const d=timing(duties[lo++],offset,changes)
        if(d.times[0]<=t&&direction===(t<d.times[2]?1:0))rows.push(frame(d,t,offset))
      }
    }
    return rows
  }
  function duty(run:MetroRun){
    const i=indexes.get(run)
    return i===undefined?undefined:duties[i]
  }
  function keepUntil(run:MetroRun,offset:number,changes:Adjustments){
    const i=indexes.get(run)
    if(i===undefined)return -Infinity
    const next=duties[i+1]??duties[0],cycle=next===duties[0]?week:0
    return endTime(next,offset+cycle,changes)+cycle
  }
  return {duties,frames,timing,reserve,frame,duty,atPivot,keepUntil,returnSeconds:back+merge,id:(run:MetroRun)=>ids.get(run)??run.id}
}
