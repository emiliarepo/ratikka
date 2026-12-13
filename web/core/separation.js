// Vehicle centres on a directed route, in metres. A future shared-track
// resolver can project both chainages onto the same directed compiler edge.
export const spacing=39
export function distance(a,b){
  return a.key===b.key?b.s-a.s:Infinity
}

// Only linked duty paths share a terminal berth. Treat a reversing departure
// as occupying the switch until its rear has left the short common approach.
export function dutyDistance(table,a,b){
  const turn=table.turns?.[a.key]
  if(turn?.to!==b.key)return distance(a,b)
  const exit=b.s-table.routes[b.key].first
  if(exit>70)return Infinity
  const approach=table.routes[a.key].last-a.s
  return approach+(turn.reverse?Math.max(0,exit-30):exit)
}

function clearance(car,others,project,direction=1){
  let room=Infinity
  for(const other of others){
    if(other===car||other.parked)continue
    const d=project(car,other)*direction
    if(d>=0)room=Math.min(room,d-spacing)
  }
  return Math.max(0,room)
}

// Feed the cab's own jerk-limited brake. The final bound also protects a
// reversing driver and covers an already unsafe initial speed or steep grade.
export function drive(cab,dt,input,traffic,project=distance){
  const dir=cab.direction,v=Math.abs(cab.speed)
  const room=clearance({key:cab.route.key,s:cab.s},traffic,project,dir)
  const limit=cab.s+dir*room
  const stop=v*v/1.8+v*1.6+Math.max(0,cab.acceleration)*2
  cab.step(dt,room<=stop?{...input,brake:1}:input)
  if(dir*(cab.s-limit)>0){
    cab.s=limit
    cab.speed=cab.acceleration=cab.traction=0
    cab.holding=true
    cab.brake=1
  }
}

// Each held duty keeps its immutable service-day offset and a separate chart
// clock. Sample the chart even while slowing: doors, dwell and the handoff to
// the next run must all follow the actual car rather than wall time.
function advance(table,e,local,dt,room){
  const {run}=e,chart=table.charts[e.key]
  const end=local+dt
  const next=chart.sample(run,end)
  const v=e.speed
  const allowed=room<1e-5?0:Math.min(v+1.2*dt,Math.sqrt(2*Math.max(0,room-v*dt)))
  const travel=Math.min(room,(v+allowed)*.5*dt)
  if(next.s-e.s<=travel+1e-8){
    const current=table.current?.(run,end)??run
    if(current!==run)return {...e,...table.charts[current.key].sample(current,end),
      key:current.key,run:current,flip:current.flip,local:end}
    return {...e,...next,local:end}
  }

  // Invert only this frame's monotone chart segment. Never move a sampled
  // position by hand: that could put open doors between platforms.
  let lo=local,hi=end
  if(travel>1e-8){
    for(let i=0;i<22;i++){
      const mid=(lo+hi)/2
      if(chart.sample(run,mid).s<=e.s+travel)lo=mid
      else hi=mid
    }
  }
  return {...e,...chart.sample(run,lo),local:lo,speed:allowed,acceleration:(allowed-v)/dt}
}

export class Separation{
  constructor(table,time,saved=[],project=(a,b)=>dutyDistance(table,a,b)){
    this.table=table
    this.time=time
    this.project=project
    this.held=new Map()
    for(const {id,offset,local,speed} of saved){
      const run=table.byId.get(id)
      if(!run)continue
      const uid=run.vehicle??run.uid
      this.held.set(uid,{...table.charts[run.key].sample(run,local),run,uid,key:run.key,
        offset,local,speed,number:run.number,flip:run.flip})
    }
    this.previous=[]
  }
  save(){
    return Array.from(this.held.values(),e=>({id:e.run.uid,offset:e.offset,local:e.local,speed:e.speed}))
  }
  at(time,own,displaced){
    // Waiting on an island can skip several minutes. Step through arrivals
    // during the skip so an approaching car cannot leap past a parked cab.
    // A seek to another part of the service week starts a fresh snapshot.
    if(time<this.time||time-this.time>3600){
      this.held.clear()
      this.previous=[]
      this.time=time
    }
    while((own||this.held.size)&&time-this.time>.5)this.update(this.time+.5,own,displaced)
    return this.update(time,own,displaced)
  }
  update(time,own,displaced){
    const dt=time-this.time
    this.time=time
    const all=this.table.at(time)
    if(!own&&!this.held.size){
      this.previous=displaced?all.filter(e=>e.uid!==displaced):all
      return this.previous
    }
    const live=new Map()
    for(const e of all)if(e.uid!==displaced)live.set(e.uid,e)
    this.held.delete(displaced)
    if(dt>0){
      const leaders=own?[own]:[]
      leaders.push(...this.held.values())
      const traffic=own?[...this.previous,own]:this.previous
      for(const e of this.previous){
        if(e.uid===displaced)continue
        const held=this.held.has(e.uid)
        const available=clearance(e,held?traffic:leaders,this.project)
        if(!held&&available>e.speed*dt+(e.speed+1.2*dt)**2/2)continue
        if(held&&available<1e-5&&!e.speed&&e.stop<0){
          if(e.acceleration)this.held.set(e.uid,{...e,acceleration:0})
          continue
        }
        const local=e.local??(time-dt-e.offset)
        const next=advance(this.table,e,local,dt,available)
        if(!next.active)this.held.delete(e.uid)
        else if(held||next.local<local+dt)this.held.set(e.uid,next)
      }
    }
    for(const [uid,e] of this.held)live.set(uid,e)
    this.previous=Array.from(live.values())
    return this.previous.slice()
  }
}
