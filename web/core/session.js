import {aisle,entrance,landing,openAtRest,sideOf,cabEnd,seatInSight,stride,beside,guardBody} from '../interior/index.js'
import {freeSeat,seats} from '../interior/layout.js'
// Service time, roles and vehicle ownership are independent of input and rendering.
import {Separation,drive,spacing} from './separation.js'
import {stepWalker} from './stride.js'
import {Cab,FixedClock} from './drive.js'
import {clamp,mod} from './route.js'

const DAY=86400
export const numberFor=entry=>entry.number??entry.run.number??638+mod(Math.floor(entry.run.start/50),10)
export const other=key=>key.replace(/-([01])$/,(_,direction)=>'-'+(1-direction))

function preferred(a,b,key){
  if(a.key!==b.key)return a.key===key||b.key!==key&&a.key<b.key
  return (a.uid??a.index)<(b.uid??b.index)
}
export function helsinkiTime(date=new Date()){
  const format=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Helsinki',weekday:'short',
    hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'})
  const values=Object.fromEntries(format.formatToParts(date).map(({type,value})=>[type,value]))
  const day=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(values.weekday)
  return day*DAY+Number(values.hour)*3600+Number(values.minute)*60+Number(values.second)
}
export function stopPoint(route,index){
  const stop=route.stops[index]
  const p=route.pose(stop.s+4.1,stop.side*2.39)
  // Look back down the platform, towards the approaching tram.
  return {...p,y:p.y+.27,bearing:p.bearing+Math.PI+stop.side*.31}
}

const isCab=view=>['cab','saloon','aisle','exterior','chase','front'].includes(view)
const still=()=>({s:0,speed:0,acceleration:0,doors:0,doorSide:1,stop:-1,traction:0,brake:0})
const zero=()=>({x:0,z:0})
export class Session{
  constructor(routes,table,ground){
    this.routes=routes
    this.table=table
    this.ground=ground
    this.rate=1
    this.clock=66276
    this.separation=new Separation(table,this.clock)
    this.elapsed=0
    this.fixed=new FixedClock()
    this.key='12-0'
    this.mode='menu'
    this.view='exterior'
    this.seat=3
    this.number=638
    this.train=still()
    this.train.s=3790
    this.walker=null
    this.velocity=zero()
    this.traffic=[]
    this.controlled=null
    this.displaced=null
    this.ride=null
    this.parked=null
    this.lastEvent=''
    this.record=null
    this.finished=false
    this.paused=false
    this.meters=0
    this.halt=0
  }
  get route(){return this.routes[this.key]}
  get walking(){return this.mode==='walk'}
  get standing(){return this.mode==='ride'&&this.view==='aisle'}
  get seated(){return this.mode==='ride'&&this.view==='saloon'}
  get inside(){return this.standing||this.seated}
  stand(){
    const seat=seats[this.seat]
    this.rider=aisle(seat.z,seat.facing===1?0:Math.PI)
    this.velocity=zero()
    this.view='aisle'
  }
  interaction(){
    if(this.seated)return 'stand'
    if(this.standing){
      const p=this.rider, end=cabEnd(this.train)
      if(end*p.z>14.1&&-end*Math.cos(p.bearing)>.55)return 'take'
      const index=seatInSight(p,this.number)
      if(index>=0)return index
    }
    return !this.walking&&openAtRest(this.train)&&this.stop>=0?'exit':null
  }
  get pace(){return Math.hypot(this.velocity.x,this.velocity.z)}
  get pose(){
    if(!this.walking)return this.route.pose(this.train.s)
    const p=this.walker
    return {...p,tx:Math.sin(p.bearing),tz:-Math.cos(p.bearing)}
  }
  get stop(){return this.walking?-1:this.route.atStop(this.train.s,6.5)}
  get next(){
    const t=this.train
    const here=this.stop
    return here>=0&&Math.abs(t.speed)<.11&&t.doors>.001?here:this.route.next(t.s,t.direction)
  }
  get atEnd(){
    const s=this.train.s
    return !this.walking&&!this.ride?.run.next&&Math.abs(this.train.speed)<.1&&Math.abs(s-this.route.last)<6.5
  }
  start({mode,key,index=0,time,point,view,number=638,s,rideId,offset,manual,parked,displaced,meters=0,seat=3,queue,rider}){
    if(!this.routes[key]||!['walk','drive','ride'].includes(mode))throw Error('Unknown journey')
    const route=this.routes[key]
    index=clamp(index|0,0,mode==='ride'?route.serviceCount-2:route.stops.length-1)
    // A map jump to a live tram keeps that session's delayed chart.
    if(!queue&&rideId&&time===this.clock)queue=this.separation.save()
    this.key=key
    this.clock=Number.isFinite(time)?time:helsinkiTime()
    this.separation=new Separation(this.table,this.clock,queue)
    this.rate=1
    this.fixed=new FixedClock()
    this.meters=meters
    this.rider=null
    this.seat=clamp(seat|0,0,67)
    this.paused=false
    this.controlled=null
    this.displaced=displaced??null
    if(displaced&&!this.table.byId.has(displaced)){
      const old=Object.keys(this.routes).map(k=>displaced.replace('/', '/'+k+'/')).find(id=>this.table.byId.has(id))
      this.displaced=old??displaced
    }
    this.ride=null
    this.parked=parked?{...parked,cab:new Cab(this.routes[parked.key],parked.cab.s,parked.cab)}:null
    this.walker=null
    this.velocity=zero()
    this.number=number
    this.mode=mode
    this.finished=false
    this.lastEvent=''
    this.halt=0
    if(mode==='drive'){
      this.view=isCab(view)?view:'cab'
      this.train=new Cab(route,clamp(s??route.stops[index].s,route.first,route.last),manual)
      if(!manual){
        this.train.stop=route.atStop(this.train.s)
        this.train.doorSide=route.stops[this.train.stop]?.side??1
        // A fresh start takes ownership of an occupied berth, including
        // a stopped departure chart at the very same terminal platform.
        const next=this.table.turns?.[key]?.to
        const adjacent=this.table.at(this.clock).find(entry=>{
          const at=entry.key===key?entry.s:this.table.sharing?.map(entry.key,key,entry.s)
          if(at!=null&&Math.abs(at-this.train.s)<spacing)return true
          return entry.key===next&&entry.stop===0&&route.last-this.train.s<6.5
        })
        this.displaced=adjacent?.uid??null
      }
    }else if(mode==='ride'){
      // Pre-network saves used date/trip instead of date/route/trip.
      const run=rideId&&(this.table.byId.get(rideId)??this.table.byId.get(rideId.replace('/', '/'+key+'/')))
      const entry=run&&run.key===key&&Number.isFinite(offset)?
        {key,run,offset,uid:run.vehicle??run.uid,time:this.clock}:this.table.ride(key,index,this.clock)
      this.clock=entry.time
      this.follow(entry,isCab(view)?view:'saloon')
      if(rider&&[rider.x,rider.z,rider.bearing,rider.pitch].every(Number.isFinite)){
        const x=beside(rider,Math.sign(rider.x))?clamp(rider.x,-1,1):clamp(rider.x,-.14,.14)
        this.rider=aisle(rider.z,rider.bearing,clamp(rider.pitch,-1.48,1.45),x)
      }
    }else{
      const look=point??stopPoint(route,index)
      const p=this.ground.spawn(look.x,look.z,point?51:7)
      if(!p)throw Error('Choose a point on land, closer to the tram line.')
      this.walker={...p,bearing:look.bearing??0,pitch:look.pitch??-.048}
      this.view=view==='follow'?'follow':'walk'
      this.train=still()
    }
    this.refresh()
  }
  follow(entry,view){
    if(this.clock!==this.separation.time)this.separation=new Separation(this.table,this.clock)
    this.mode='ride'
    this.view=view
    this.key=entry.key
    this.ride={key:entry.key,uid:entry.run.uid,offset:entry.offset,run:entry.run}
    this.controlled=entry.uid
    this.displaced=null
    this.number=numberFor(entry)
    this.seat=freeSeat(this.number,this.seat)
    this.rider=aisle(seats[this.seat].z,entry.run.flip?Math.PI:0)
    this.train=this.sample()
    this.finished=false
    this.velocity=zero()
    this.walker=null
  }
  sample(){
    const {offset}=this.ride
    const held=this.separation.held.get(this.controlled)
    const local=held?.local??this.clock-offset
    const run=this.table.current?.(this.ride.run,local)??this.ride.run
    if(run!==this.ride.run){
      this.key=run.key
      this.ride={key:run.key,uid:run.uid,run,offset}
    }
    const state=this.table.charts[run.key].sample(run,local)
    if(held){state.speed=held.speed;state.acceleration=held.acceleration}
    state.flip=run.flip??false
    // Let riders look around and get off a terminating car even after its
    // service has left the board. The clock stays live.
    if(!state.active&&state.stop===this.route.stops.length-1){
      state.doors=1
      state.until=0
      this.finished=true
    }
    state.traction=clamp(state.acceleration/1.1,0,1)
    state.brake=clamp(-state.acceleration/1.1,0,1)
    return state
  }
  refresh(){
    const own=this.mode==='drive'?{key:this.key,s:this.train.s,speed:this.train.speed}:
      this.parked?{key:this.parked.key,s:this.parked.cab.s}:null
    this.traffic=this.separation.at(this.clock,own,this.displaced)
    if(this.parked){
      const p=this.parked
      this.traffic.push({...p.cab,key:p.key,parked:true,uid:'own',run:{start:0},number:p.number})
    }
  }
  turnBack(){
    const t=this.train,link=this.table.turns?.[this.key]
    if(this.mode!=='drive'||!link||!this.atEnd||Math.abs(t.speed)>.02)return false
    const next=this.routes[link.to]
    if(!next)return false
    // Keep an early stop exactly where the driver braked, including a partial
    // door cycle. A loop carries the cab forward. A stub terminal changes ends.
    const delta=t.s-this.route.last
    const at=next.first+(link.reverse?-delta:delta)
    this.key=next.key
    this.train=new Cab(next,at,{flip:!!t.flip!==link.reverse,holding:true,
      doors:t.doors,open:t.open,doorSide:next.stops[0].side,stop:0,interlock:t.interlock,
      approach:Math.min(at,next.first)})
    this.finished=false
    this.refresh()
    return true
  }
  takeOver(){
    if(this.mode!=='ride')return false
    const t=this.train
    this.velocity=zero()
    this.displaced=this.controlled
    this.controlled=null
    this.ride=null
    this.mode='drive'
    this.view='cab'
    this.rate=1
    this.finished=false
    this.train=new Cab(this.route,t.s,{speed:t.speed,acceleration:t.acceleration,
      flip:t.flip,holding:t.speed<.015,doors:t.doors,open:t.doors>.4,doorSide:t.doorSide,stop:t.stop})
    this.refresh()
    return true
  }
  // An entry point must be on the platform side of the car. Avoid offering a
  // train on the adjacent track or on the other level of a crossing.
  boardable(){
    if(!this.walking)return null
    const p=this.walker
    let best=null,near=Infinity
    for(const entry of this.traffic){
      if(!openAtRest(entry))continue
      const route=this.routes[entry.key]
      if(!entry.parked&&entry.stop>=route.serviceCount-1)continue
      const pos=route.pose(entry.s)
      const dx=p.x-pos.x,dz=p.z-pos.z
      if(Math.abs(p.y-pos.y)>1.65||Math.hypot(dx,dz)>25)continue
      const n=route.nearest(p.x,p.z,entry.s-20,entry.s+20)
      const r=n.lateral*entry.doorSide,dist=Math.hypot(n.distance,Math.max(0,Math.abs(n.s-entry.s)-15))
      if(r<.85||r>7.5||Math.abs(n.s-entry.s)>19.8)continue
      if(best&&(dist>near+.05||Math.abs(dist-near)<=.05&&!preferred(entry,best,this.key)))continue
      if(!entrance(route,entry,p))continue
      best=entry;near=dist
    }
    return best
  }
  nearby(max=36){
    const p=this.pose
    let closest=null
    for(const [key,route] of Object.entries(this.routes)){
      for(let index=0;index<route.serviceCount-1;index++){
        const stop=route.stops[index]
        const mid=route.pose(stop.s,stop.side*2.41)
        if(Math.abs(mid.y-p.y)>2||Math.hypot(mid.x-p.x,mid.z-p.z)>max+25)continue
        const hit=route.nearest(p.x,p.z,stop.s-18,stop.s+18)
        const dist=Math.hypot(hit.lateral-stop.side*2.41,Math.max(0,Math.abs(hit.s-stop.s)-16))
        const cost=Math.min(Math.hypot(mid.x-p.x,mid.z-p.z),dist)+.009*Math.abs(hit.s-stop.s)
        if(cost>=max)continue
        const candidate={key,index,stop,distance:cost}
        const tie=closest&&Math.abs(cost-closest.distance)<(stop.code===closest.stop.code ? .5 : .001)
        if(!closest||(tie?preferred(candidate,closest,this.key):cost<closest.distance))closest=candidate
      }
    }
    return closest
  }
  wait(){
    if(!this.walking)return false
    const p=this.nearby(11)
    if(!p)return false
    const when=this.clock+10
    const first=this.table.nextAt(p.stop.code,when,1,this.key)[0]
    if(!first)return false
    const trip=this.table.ride(first.key,first.index,when)
    // Jump to a held departure, preserving the player's place on the island.
    this.clock=Math.max(this.clock,trip.time)
    this.refresh()
    return true
  }
  board(entry=this.boardable()){
    if(!entry||!this.walking||!openAtRest(entry))return false
    if(!this.traffic.includes(entry)||(!entry.parked&&entry.stop>=this.routes[entry.key].serviceCount-1))return false
    const portal=entrance(this.routes[entry.key],entry,this.walker)
    if(!portal)return false
    const {d,along,out}=portal,look=this.walker
    if(entry.parked){
      const p=this.parked
      this.mode='drive'
      this.view='cab'
      this.key=p.key
      this.number=p.number
      this.train=p.cab
      this.parked=null
      this.walker=null
      this.velocity=zero()
    }else{
      this.parked=null
      this.follow(entry,'aisle')
      const through=out<1.6&&Math.abs(along)<d.width/2-.17
      this.rider=through?aisle(d.z+along,look.bearing+d.yaw,look.pitch,d.side*.99):
        aisle(d.z,-d.side*Math.PI/2,-.12,d.side*.74)
    }
    this.rate=1
    this.refresh()
    return true
  }
  alight(through=false){
    const index=this.stop
    if(this.walking||index<0||!openAtRest(this.train))return false
    const z=this.mode==='drive'?cabEnd(this.train)*15:this.standing?this.rider.z:seats[this.seat].z
    const p=landing(this.route,this.train,this.ground,z)
    if(!p)return false
    if(this.mode==='drive')this.parked={key:this.key,number:this.number,cab:this.train}
    this.mode='walk'
    this.view='walk'
    if(through){
      p.bearing+=this.rider.bearing-sideOf(this.train)*Math.PI/2
      p.pitch=this.rider.pitch
    }
    this.walker=p
    this.rate=1
    this.velocity=zero()
    this.controlled=null
    this.ride=null
    this.refresh()
    return true
  }
  stride(dt,input){
    this.meters+=stepWalker(this.walker,this.velocity,input,dt,this.ground)
  }
  advance(real,input={}){
    if(this.paused||this.mode==='menu')return
    const previous=this.walking?{...this.walker}:null
    const dt=clamp(real,0,.4)*(this.mode==='ride'?this.rate:1)
    this.elapsed+=dt
    if(this.mode==='ride'){
      this.clock+=dt
      this.refresh()
      this.train=this.sample()
    }else{
      this.fixed.add(dt,step=>{
        this.clock+=step
        if(this.mode==='drive')drive(this.train,step,input,this.traffic,this.separation.project)
        else {
          this.stride(step,input)
          this.parked?.cab.step(step)
        }
      })
    }
    if(this.mode!=='ride')this.refresh()
    if(this.standing){
      // A faster timetable must never accelerate footsteps.
      this.fixed.add(real,step=>stride(this.rider,this.velocity,input,step))
      const side=sideOf(this.train)
      if(this.rider.x*side>=.99&&this.velocity.x*side>.05&&beside(this.rider,side))this.alight(true)
    }else if(this.walking&&this.pace>.05){
      for(const t of this.traffic)guardBody(this.routes[t.key],t,this.walker,previous)
      const entry=this.boardable()
      if(entry&&!entry.parked){
        const door=entrance(this.routes[entry.key],entry,this.walker)
        if(door&&door.out<1.54&&Math.abs(door.along)<door.d.width/2-.17){
          const {yaw,side}=door.d
          if((this.velocity.x*Math.cos(yaw)-this.velocity.z*Math.sin(yaw))*side<-.05)this.board(entry)
        }
      }
    }
  }
  save(){
    const {key,mode,view,clock,number,train,walker,displaced,ride,parked,meters}=this
    if(mode==='menu')return null
    return {v:1,queue:this.separation.save(),key,mode,view,rider:mode==='ride'?{...this.rider}:null,seat:this.seat,time:clock,number,s:train.s,point:walker?{...walker}:null,
      manual:mode==='drive'?train.save():null,rideId:ride?.uid,offset:ride?.offset,displaced,
      parked:parked?{key:parked.key,number:parked.number,cab:parked.cab.save()}:null,meters}
  }
}
