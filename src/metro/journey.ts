import {clamp} from '../core/route.js'
import {stepWalker} from '../core/stride.js'
import type {JourneyInput} from '../core/session.js'
import {stationFrame,type Obstacle,type Station} from './stations/frame.js'
import {M300_DOORS} from './m300/index.js'
import {doorSeconds,dwell,extraDwell,type MetroFrame,type MetroHandover,type MetroRun,type MetroService} from './service.js'

export type MetroRole='walk'|'ride'|'drive'
export type DirectionId=0|1
export interface MetroStart {
  mode:MetroRole
  index:number
  direction:DirectionId
  time:number
  entrance?:string
}
export type MetroWalker={x:number;y:number;z:number;bearing:number;pitch:number}

function distance(a:{x:number;z:number},b:{x:number;z:number}){
  return Math.hypot(a.x-b.x,a.z-b.z)
}
const other=(d:DirectionId):DirectionId=>d===0?1:0

export class MetroJourney {
  mode:MetroRole='walk'
  direction:DirectionId=0
  clock=0
  person:MetroWalker={x:0,y:0,z:0,pitch:0,bearing:0}
  train?:MetroFrame
  station:Station
  arrived=false
  readonly handle={power:0,brake:0}
  private opening=false
  private islands
  private velocity={x:0,z:0}
  private lag:[number,number]=[0,0]
  private released=new Map<MetroRun,MetroHandover>()
  private lastEntrance=''

  constructor(readonly service:MetroService,readonly obstacles:readonly Obstacle[]){
    this.station=service.stations[0]
    this.islands=new Map(service.stations.map(s=>[s.id,{...stationFrame(s),obstacles:obstacles.filter(o=>o.stationId===s.id)}]))
  }
  get route(){return this.service.routes[this.direction]}
  get walking(){return this.mode==='walk'}
  get delays():readonly number[]{return this.lag}
  get handoffs():ReadonlyMap<MetroRun,MetroHandover>{return this.released}
  seconds(f:MetroFrame,d:DirectionId,i:number){
    return f.run.calls[i].depart+f.offset+extraDwell(f.run,f.offset,i,this.released)+this.lag[d]-this.clock
  }
  index(direction=this.direction){return this.service.routes[direction].stations.indexOf(this.station)}
  private faceTrack(index:number){
    const p=this.route.pose(this.route.stops[index].s)
    this.person.bearing=Math.atan2(p.x-this.person.x,this.person.z-p.z)
  }
  start(options:MetroStart){
    this.direction=options.direction
    const station=this.route.stations[options.index]
    if(!station||!Number.isFinite(options.time))throw Error('Choose a metro station and departure')
    if(options.mode!=='walk'&&options.index===this.route.stops.length-1)throw Error('Choose an earlier metro stop')
    this.clock=options.time
    this.station=station
    this.mode=options.mode
    this.velocity={x:0,z:0}
    this.arrived=false
    this.handle.power=this.handle.brake=0
    this.lag=[0,0]
    this.released.clear()
    this.train=undefined
    const entrance=station.entrances.find(e=>e.id===options.entrance)??station.entrances[0]
    this.lastEntrance=entrance.id
    const [x,y,z]=entrance.landing
    this.person={x,y,z,bearing:0,pitch:-.07}
    this.faceTrack(options.index)
    if(this.walking)return
    const {run,offset,depart}=this.route.next(options.index,this.clock)
    this.clock=depart-8
    this.train=this.route.sample(run,this.clock,offset)
    this.opening=true
  }
  nearestExit(){
    let result:Station['entrances'][number]|undefined,near=Infinity
    for(const entry of this.station.entrances){
      const [x,,z]=entry.landing,d=distance(this.person,{x,z})
      if(d<near||(d===near&&entry.id===this.lastEntrance)){
        near=d
        result=entry
      }
    }
    return result
  }
  exitDistance(){
    const e=this.nearestExit()
    return e?Math.hypot(this.person.x-e.landing[0],this.person.z-e.landing[2]):Infinity
  }
  next(direction:DirectionId=this.direction){
    const i=this.index(direction),route=this.service.routes[direction]
    if(i===route.stops.length-1)return
    const slot=route.next(i,this.clock-this.lag[direction]+2,this.released)
    return {...slot,depart:slot.depart+this.lag[direction]}
  }

  private atDoor(index:number,offset:number){
    const p=this.route.pose(this.route.stops[index].s+offset)
    const gap=2.86
    return {x:p.x+p.tz*gap,y:this.station.platform[0][1],z:p.z-p.tx*gap,bearing:Math.atan2(-p.tz,p.tx),pitch:-.07}
  }
  private place(index:number){
    const slots=M300_DOORS.map(d=>this.atDoor(index,d)).filter(p=>this.usable(p.x,p.z))
    slots.sort((a,b)=>distance(a,this.person)-distance(b,this.person))
    if(!slots.length)throw Error('No usable metro door')
    this.person=slots[0]
    this.velocity={x:0,z:0}
  }
  wait(direction?:DirectionId){
    if(!this.walking)return false
    this.direction=direction??this.nearerTrack()
    if(!this.next())this.direction=other(this.direction)
    const slot=this.next()
    if(!slot)return false
    this.clock=Math.max(this.clock,slot.depart-8)
    this.place(this.index())
    this.arrived=false
    return true
  }
  nearerTrack():DirectionId{
    const island=this.islands.get(this.station.id)!
    const [, ,z]=island.local([this.person.x,this.person.y,this.person.z])
    return z>0?0:1
  }
  private boarding(){
    if(!this.walking)return
    const dir=this.nearerTrack(),i=this.index(dir)
    const route=this.service.routes[dir]
    if(i>=route.stops.length-1)return
    const f=this.frames(dir).find(r=>r.stop===i&&r.doors>.94)
    if(!f)return
    for(const d of M300_DOORS){
      const p=route.pose(f.s+d),dx=this.person.x-p.x,dz=this.person.z-p.z
      const across=p.tz*dx-p.tx*dz
      if(across>=1.68&&across<=4.2&&Math.abs(p.tx*dx+p.tz*dz)<2.05)return {dir,f}
    }
  }
  canBoard(){return !!this.boarding()}
  board(){
    const at=this.boarding()
    if(!at)return false
    this.direction=at.dir
    this.train=at.f
    this.mode='ride'
    this.arrived=false
    this.velocity={x:0,z:0}
    return true
  }
  takeOver(){
    if(this.mode!=='ride'||!this.train||this.train.stop===undefined||this.train.doors<.95||this.train.stop===this.route.stops.length-1)return false
    this.opening=true
    this.mode='drive'
    return true
  }
  alight(){
    const f=this.train
    if(!f||f.stop===undefined||f.speed!==0||f.doors<.94)return false
    this.station=this.route.stations[f.stop]
    const destination=this.islands.get(this.station.id)!.centre
    this.person={...this.person,x:destination[0],y:destination[1],z:destination[2]}
    this.place(f.stop)
    if(this.mode==='drive'){
      const remaining=f.run.calls[f.stop].depart+f.offset+this.lag[this.direction]-this.clock
      this.released.set(f.run,{index:f.stop,offset:f.offset,extra:Math.max(0,dwell/2-remaining)})
    }
    this.mode='walk'
    this.train=undefined
    return true
  }
  toggleDoors(){
    const f=this.train
    if(this.mode!=='drive'||!f||f.speed!==0||f.stop===undefined)return false
    this.opening=!this.opening
    return true
  }
  frames(direction:DirectionId){
    const route=this.service.routes[direction]
    const rows=route.at(this.clock-this.lag[direction],this.released)
    const f=this.train
    if(!f||this.direction!==direction||this.mode!=='drive')return rows
    return [...rows.filter(row=>row.run.id!==f.run.id),f]
  }
  private usable(x:number,z:number){
    const island=this.islands.get(this.station.id)!
    const [u,,v]=island.local([x,this.person.y,z])
    if(u<.55||u>island.length-.55||Math.abs(v)>island.half(u)-.45)return false
    const [px,,pz]=island.world([u,0,v])
    if(Math.hypot(px-x,pz-z)>.025)return false
    return !island.obstacles.some(o=>(o.x-x)**2+(o.z-z)**2<(o.radius+.25)**2)
  }
  move(p:MetroWalker,dx:number,dz:number){
    const x=p.x+dx,z=p.z+dz
    if(!this.usable(x,z))return false
    p.x=x;p.z=z
    return true
  }
  private manual(f:MetroFrame,dt:number,input:JourneyInput){
    this.handle.brake=input.emergency?1:input.brake??0
    this.handle.power=this.handle.brake?0:input.power??0
    f.doors=clamp(f.doors+(this.opening?1:-1)*dt/doorSeconds,0,1)
    if(f.stop!==undefined){
      const call=f.run.calls[f.stop],available=call.depart+f.offset+this.lag[this.direction]+extraDwell(f.run,f.offset,f.stop,this.released)
      if(this.opening||f.doors>0||f.stop===this.route.stops.length-1||!input.power||input.brake||input.emergency||available>this.clock){
        this.lag[this.direction]+=Math.max(0,this.clock-available)
        return
      }
      f.next=f.stop+1
      f.stop=undefined
    }
    const target=this.route.stops[f.next].s,remaining=target-f.s
    const acceleration=input.emergency?-1.5:input.brake?-1.25*input.brake:input.power?1.12*input.power:-.045
    let ceiling=Math.sqrt(2*1.12*remaining)
    for(let i=0;i<180;i+=4)ceiling=Math.min(ceiling,Math.sqrt(this.route.limit(f.s+i)**2+2*i))
    const speed=Math.max(0,Math.min(ceiling,f.speed+dt*acceleration))
    const distance=dt*(speed+f.speed)/2
    if(remaining<=distance+.005){
      f.speed=0;f.s=target;f.stop=f.next
      this.station=this.route.stations[f.stop]
    }else{
      f.s+=distance
      f.speed=speed
    }
    const previous=f.run.calls[f.next-1].depart,start=this.route.stops[f.next-1].s
    let low=previous,high=f.run.calls[f.next].arrive
    const leg=f.run.legs[f.next-1]
    for(let i=0;i<13;i++){
      const t=(low+high)/2
      if(start+leg(t-previous).s<f.s)low=t
      else high=t
    }
    this.lag[this.direction]=Math.max(0,this.clock-high-f.offset-extraDwell(f.run,f.offset,f.next,this.released))
  }
  advance(dt:number,input:JourneyInput){
    if(!(dt>0&&Number.isFinite(dt)))return
    const steps=Math.ceil(60*dt),tick=dt/steps
    for(let k=0;k<steps;k++){
      this.clock+=tick
      const f=this.train
      if(!f){
        stepWalker(this.person,this.velocity,input,tick,this)
        continue
      }
      if(this.mode==='drive')this.manual(f,tick,input)
      else{
        this.train=this.route.sample(f.run,this.clock-this.lag[this.direction],f.offset,this.released)
        const t=this.train
        if(t.stop!==undefined){
          this.station=this.route.stations[t.stop]
          if(t.stop===this.route.stops.length-1&&this.seconds(t,this.direction,t.stop)<3.7)
            this.arrived=this.alight()
        }
      }
    }
  }
}
