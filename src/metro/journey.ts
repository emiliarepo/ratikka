import {readEastCheckpoint,type EastCheckpoint,type EastWalk} from './east-access/walk.js'
import {eastStation} from './east-access/geometry.js'
import type {Layout,PassageWalk} from './passage/walk.js'
import {clamp} from '../core/route.js'
import {stepWalker} from '../core/stride.js'
import type {JourneyInput} from '../core/session.js'
import {stationFrame,type Obstacle,type Point,type Station} from './stations/frame.js'
import {M300_DOORS,M300_DOOR_WIDTH} from './m300/index.js'
import {Dispatch,isSavedHolds,type SavedHold} from './dispatch.js'
import {doorSeconds,shift,type Adjustments,type MetroFrame,type MetroRoute,type MetroRun,type MetroService} from './service.js'

export type MetroRole='walk'|'ride'|'drive'
export type DirectionId=0|1
export interface MetroStart {
  mode:MetroRole
  index:number
  direction:DirectionId
  line?:MetroFrame['run']['trip']['line']
  time:number
  entrance?:string
}
export type MetroWalker={x:number;y:number;z:number;bearing:number;pitch:number}
export interface MetroTrainSave {
  runId:string
  origin?:{station:string;s:number}
  offset:number
  s:number
  speed:number
  doors:number
  stop?:number
  next:number
  opening:boolean
}
export interface MetroSave {
  v:1
  kind:'metro'
  mode:MetroRole
  direction:DirectionId
  station:string
  stationName:string
  time:number
  person:MetroWalker
  train?:MetroTrainSave
  holds?:SavedHold[]
  eastAccess?:EastCheckpoint
}

const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)
const plain=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype

export function isMetroSaveLike(value:unknown):value is MetroSave{
  if(!plain(value))return false
  if(value.v!==1||value.kind!=='metro')return false
  if(value.mode!=='walk'&&value.mode!=='ride'&&value.mode!=='drive')return false
  if(value.direction!==0&&value.direction!==1)return false
  if(typeof value.station!=='string'||!value.station||typeof value.stationName!=='string')return false
  if(!finite(value.time)||value.time<0||value.time>1e7)return false
  const p=value.person
  if(!plain(p)||!finite(p.x)||!finite(p.y)||!finite(p.z)||!finite(p.bearing)||!finite(p.pitch))return false
  if(value.holds!==undefined&&!isSavedHolds(value.holds))return false
  if(value.eastAccess!==undefined&&(value.mode!=='walk'||!readEastCheckpoint(value.eastAccess)))return false
  if(value.mode==='walk')return value.train===undefined
  const t=value.train
  if(!plain(t)||typeof t.runId!=='string'||!t.runId)return false
  if(t.origin!==undefined&&(!plain(t.origin)||typeof t.origin.station!=='string'||!finite(t.origin.s)))return false
  if(!finite(t.offset)||!finite(t.s)||!finite(t.speed)||t.speed<0||!finite(t.doors)||t.doors<0||t.doors>1)return false
  if(typeof t.next!=='number'||!Number.isInteger(t.next)||t.next<0||typeof t.opening!=='boolean')return false
  if(t.stop!==undefined&&(typeof t.stop!=='number'||!Number.isInteger(t.stop)||t.stop<0))return false
  return true
}

// The old Ruoholahti–Kulosaari and new Koivusaari–Kulosaari timetables
// share trip IDs. Adding stops at the *start* of a route also changes
// every eastbound track distance. Never shift a ten-stop save twice.
function locateTrain(t:MetroTrainSave,station:string,route:MetroService['routes'][number]){
  const {stops}=route
  let origin=t.origin
  const ruoholahti=stops.findIndex(s=>s.station==='1000101')
  if(!origin&&ruoholahti>=2&&stops[ruoholahti-2].station==='1000119'&&stops[ruoholahti-1].station==='1000118'){
    // Legacy public v1 didn't store an origin. Match the occupied
    // platform by ID, or a moving train against its old track interval.
    const i=stops.findIndex(s=>s.station===station)
    const legacy=t.stop!==undefined?t.stop+ruoholahti===i:
      t.next<=i||t.s<stops[t.next-1]?.s-12
    if(i>=ruoholahti&&legacy)origin={station:'1000101',s:353.279}
  }
  const kulosaari=stops.findIndex(s=>s.station==='1000108')
  if(!origin&&kulosaari>0&&/^10001(09|10|11)$/.test(stops[0].station)){
    // All shipped westbound archives before the origin-aware save and
    // this eastern extension begin at the same Kulosaari chainage.
    // The branch cannot reinterpret a legacy save as boarding ahead of
    // Kulosaari; refuse if its old station/index do not agree.
    const launch=stops.findIndex(s=>s.station===station)
    if(launch<kulosaari||t.next+kulosaari>=stops.length||
      t.stop!==undefined&&t.stop+kulosaari!==launch)return
    origin={station:'1000108',s:352.955}
  }
  if(!origin)return t
  const prefix=stops.findIndex(s=>s.station===origin.station)
  if(prefix<0)return
  const s=t.s+(stops[prefix].s-origin.s)
  const next=t.next+prefix,stop=t.stop===undefined?undefined:t.stop+prefix
  if(next>=stops.length||stop!==undefined&&stops[stop]?.station!==station)return
  if(s<stops[0].s-12||s>stops.at(-1)!.s+12)return
  return {...t,s,next,stop}
}

function berthTolerance(station:Station,direction:DirectionId,eastPractice:boolean){
  const platform=station.platform
  const length=(a:number,b:number)=>Math.hypot(platform[a][0]-platform[b][0],platform[a][2]-platform[b][2])
  const span=Math.min(length(0,1),length(2,3))
  const nominal=span>=91?12:Math.max(0,span/2-M300_DOORS.at(-1)!-M300_DOOR_WIDTH/2)
  // Measured on the actual articulated mesh, both jambs on every door.
  // Taper loss exceeds 20 cm at +5.4 m (Siilitie E), -5.6 m (Siilitie W)
  // and -5.4 m (Itäkeskus W). Leave space for sub-sample variation.
  return eastPractice&&(station.id==='1000110'||station.id==='1000111'&&direction===1)?Math.min(5,nominal):nominal
}

export function isMetroSave(value:unknown,service:MetroService):value is MetroSave{
  if(!isMetroSaveLike(value)||service.tapiola&&(value.mode==='drive'||value.holds?.length))return false
  const route=service.routes[value.direction]
  if(!route.stations.some(s=>s.id===value.station))return false
  if(!value.train)return true
  const t=value.train
  if(t.next>=route.stops.length)return false
  if(t.stop!==undefined&&t.stop>=route.stops.length)return false
  const pose=locateTrain(t,value.station,route)
  if(!pose||!route.runs.some(r=>r.id===t.runId))return false
  if(service.eastCabPractice&&value.mode==='drive'){
    // Manual authority never extends beyond the signed passenger berths,
    // even if a save was edited to name one of the fitted branch poses.
    if(pose.s<route.stops[0].s-.001||pose.s>route.stops.at(-1)!.s+.001) return false
    if(pose.stop===undefined)return pose.doors===0&&!pose.opening
    if(pose.speed!==0||Math.abs(pose.s-route.stops[pose.stop].s)>berthTolerance(route.stations[pose.stop],value.direction,true)+.00001)return false
  }
  return true
}

// Compare the saved state to the exact clock and dispatch decisions
// that Ride will sample, without moving the player, reinterpreting a
// delayed train as Drive, or manufacturing missing historical holds.
function rideTimetableMatches(route:MetroRoute,run:MetroRun,t:MetroTrainSave,clock:number,holds:Adjustments){
  const step=1/60,positionSlop=.075
  const at=route.sample(run,clock,t.offset,holds),next=route.sample(run,clock+step,t.offset,holds)
  const travel=next.s-t.s,maxTravel=Math.max(at.speed,next.speed)*step+positionSlop
  return !at.path&&!next.path&&Math.abs(at.s-t.s)<=positionSlop&&
    Math.abs(at.speed-t.speed)<=.25&&Math.abs(at.doors-t.doors)<=.15&&at.stop===t.stop&&
    travel>=-positionSlop&&travel<=maxTravel
}

export function metroResumeIssue(save:MetroSave,service:MetroService):'ride-timetable-mismatch'|undefined{
  if(save.mode!=='ride'||!save.train||!isMetroSave(save,service))return
  const route=service.routes[save.direction],t=locateTrain(save.train,save.station,route)!
  const run=route.runs.find(r=>r.id===t.runId)!
  const dispatch=new Dispatch()
  if(dispatch.load(service,save.holds??[])&&!rideTimetableMatches(route,run,t,save.time,dispatch.changes))
    return 'ride-timetable-mismatch'
}

function distance(a:{x:number;z:number},b:{x:number;z:number}){
  return Math.hypot(a.x-b.x,a.z-b.z)
}
const other=(d:DirectionId):DirectionId=>d===0?1:0

export class MetroJourney {
  access?:PassageWalk
  eastWalk?:EastWalk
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
  private dispatch=new Dispatch()
  private lastEntrance=''

  constructor(readonly service:MetroService,readonly obstacles:readonly Obstacle[],
    private readonly eastern?:{pack:string;supports:(id:string,deck:DirectionId)=>boolean;
      platform:(id:string,direction:DirectionId,foot:Point,to?:Point)=>boolean}){
    this.station=service.stations[0]
    const decks=new Set(service.routes.flatMap(r=>r.stations))
    this.islands=new Map([...decks].map(s=>[s,{...stationFrame(s),obstacles:obstacles.filter(o=>o.stationId===s.id)}]))
  }
  get route(){return this.service.routes[this.direction]}
  get walking(){return this.mode==='walk'}
  get changes(){return this.dispatch.changes}
  seconds(f:MetroFrame,i:number){
    return f.run.calls[i].depart+f.offset+shift(f.run,f.offset,i,this.changes)-this.clock
  }
  index(direction=this.direction){return this.service.routes[direction].stations.findIndex(s=>s.id===this.station.id)}
  private faceTrack(index:number){
    const p=this.route.pose(this.route.stops[index].s)
    this.person.bearing=Math.atan2(p.x-this.person.x,this.person.z-p.z)
  }
  start(options:MetroStart){
    if(this.service.tapiola&&options.mode==='drive')throw Error('Use Ride along on the Tapiola timetable preview')
    this.direction=options.direction
    const station=this.route.stations[options.index]
    if(!station||!Number.isFinite(options.time))throw Error('Choose a metro station and departure')
    if(options.mode!=='walk'&&options.index===this.route.stops.length-1)throw Error('Choose an earlier metro stop')
    this.clock=options.time
    this.station=station
    this.access=undefined
    this.eastWalk=undefined
    this.mode=options.mode
    this.velocity={x:0,z:0}
    this.arrived=false
    this.handle.power=this.handle.brake=0
    this.changes.clear()
    this.train=undefined
    const entrance=station.entrances.find(e=>e.id===options.entrance)??station.entrances[0]
    this.lastEntrance=entrance?.id??''
    const [x,y,z]=entrance?.landing??this.islands.get(station)!.centre
    this.person={x,y,z,bearing:0,pitch:-.07}
    this.faceTrack(options.index)
    if(this.walking)return
    const {run,offset,depart}=this.route.next(options.index,this.clock,undefined,options.line)
    this.clock=depart-8
    this.train=this.route.sample(run,this.clock,offset)
    this.opening=true
  }
  save():MetroSave|null{
    if(this.access)return null
    const eastAccess=this.eastWalk&&this.eastern&&this.eastWalk.checkpoint(this.eastern.pack,this.person)
    if(this.eastWalk&&!eastAccess)return null
    const base:MetroSave={
      v:1,kind:'metro',mode:this.mode,direction:this.direction,
      station:this.station.id,stationName:this.station.fi,time:this.clock,
      person:{...this.person},
    }
    if(eastAccess)base.eastAccess=eastAccess
    const holds=this.dispatch.save(this.service,this.clock)
    if(holds.length)base.holds=holds
    if(this.mode==='walk'||!this.train)return base
    const f=this.train
    return {
      ...base,
      train:{
        origin:{station:this.route.stops[0].station,s:this.route.stops[0].s},
        runId:f.run.id,offset:f.offset,s:f.s,speed:f.speed,doors:f.doors,
        ...(f.stop!==undefined?{stop:f.stop}:{}),
        next:f.next,opening:this.opening,
      },
    }
  }
  restore(save:MetroSave,verifyRideTimetable=false):boolean{
    if(!isMetroSave(save,this.service))return false
    if(save.eastAccess&&(!this.eastern||save.eastAccess.asset!==this.eastern.pack||
       save.direction!==save.eastAccess.deck||!this.eastern.supports(save.eastAccess.entrance,save.direction)))return false
    const dispatch=new Dispatch()
    if(!dispatch.load(this.service,save.holds??[]))return false
    const route=this.service.routes[save.direction],t=save.train&&locateTrain(save.train,save.station,route)
    const run=t&&route.runs.find(r=>r.id===t.runId)
    if(save.train&&(!run||!t))return false
    if(verifyRideTimetable&&save.mode==='ride'&&run&&t&&!rideTimetableMatches(route,run,t,save.time,dispatch.changes))
      return false
    const station=route.stations.find(s=>s.id===save.station)
    if(!station)return false
    const person={...save.person}
    let entrance=station.entrances[0]
    // Never transport a rider, or move a valid walking save. An older walk
    // can now be inside a new wall; only consider exits on this exact deck.
    if(save.mode==='walk'&&!save.eastAccess&&Math.abs(person.y-station.platform[0][1])<.025&&
       this.footing(station,save.direction,person.x,person.z)==='blocked'){
      let nearest=Infinity
      for(const entry of station.entrances){
        const [x,y,z]=entry.landing,d=Math.hypot(person.x-x,person.z-z)
        if(d>=nearest||Math.abs(y-station.platform[0][1])>=.025||
           this.footing(station,save.direction,x,z)!=='clear')continue
        entrance=entry
        nearest=d
      }
      if(!Number.isFinite(nearest))return false
      ;[person.x,person.y,person.z]=entrance.landing
    }
    this.direction=save.direction
    this.clock=save.time
    this.station=station
    this.access=undefined
    this.eastWalk=undefined
    this.mode=save.mode
    this.velocity={x:0,z:0}
    this.arrived=false
    this.handle.power=this.handle.brake=0
    this.dispatch=dispatch
    this.person=person
    this.lastEntrance=entrance?.id??''
    if(save.mode==='walk'||!t||!run){
      this.train=undefined
      this.opening=false
      return true
    }
    this.train={
      run,offset:t.offset,s:t.s,speed:t.speed,doors:t.doors,
      stop:t.stop,next:t.next,
    }
    this.opening=t.opening
    return true
  }
  chooseHallExit(route:Layout,entrance:string){
    const next=this.access?.branch(route,entrance)
    if(!next)return false
    this.access=next
    this.lastEntrance=entrance
    return true
  }
  nearestExit(){
    let result:Station['entrances'][number]|undefined,near=Infinity
    for(const entry of this.station.entrances){
      if(this.eastern&&eastStation(this.station.id)&&!this.eastern.supports(entry.id,this.direction))continue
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
  changePlatform(){
    if(!this.walking||!this.station.platforms||this.eastern&&eastStation(this.station.id))return false
    const entrance=this.nearestExit()!
    this.direction=other(this.direction)
    const index=this.index()
    this.station=this.route.stations[index]
    this.lastEntrance=entrance.id
    const [x,y,z]=this.station.entrances.find(e=>e.id===entrance.id)!.landing
    this.person={x,y,z,bearing:0,pitch:-.07}
    this.velocity={x:0,z:0}
    this.faceTrack(index)
    return true
  }
  next(direction:DirectionId=this.direction){
    const i=this.index(direction),route=this.service.routes[direction]
    if(i===route.stops.length-1)return
    return route.next(i,this.clock+2,this.changes)
  }

  private atDoor(index:number,s:number){
    const p=this.route.pose(s)
    const side=this.route.stops[index].side==='left'?1:-1
    const gap=side*2.86
    return {x:p.x+p.tz*gap,y:this.station.platform[0][1],z:p.z-p.tx*gap,bearing:Math.atan2(-side*p.tz,-side*p.tx),pitch:-.07}
  }
  private place(index:number,s:number){
    const slots=M300_DOORS.map(d=>this.atDoor(index,s+d)).filter(p=>this.usable(p.x,p.z))
    slots.sort((a,b)=>distance(a,this.person)-distance(b,this.person))
    if(!slots.length)throw Error('No usable metro door')
    this.person=slots[0]
    this.velocity={x:0,z:0}
  }
  wait(direction?:DirectionId){
    if(!this.walking||this.eastWalk)return false
    const stay=!!this.eastern&&eastStation(this.station.id)&&!!this.station.platforms
    if(stay&&direction!==undefined&&direction!==this.direction)return false
    this.direction=direction??this.nearerTrack()
    if(!stay&&!this.next())this.direction=other(this.direction)
    const slot=this.next()
    if(!slot)return false
    this.station=this.route.stations[this.index()]
    this.clock=Math.max(this.clock,slot.depart-8)
    this.place(this.index(),this.route.sample(slot.run,this.clock,slot.offset,this.changes).s)
    this.arrived=false
    return true
  }
  nearerTrack():DirectionId{
    if(this.station.platforms)return this.direction
    const island=this.islands.get(this.station)!
    const [, ,z]=island.local([this.person.x,this.person.y,this.person.z])
    return z>0?0:1
  }
  private boarding(){
    if(!this.walking||this.eastWalk)return
    const dir=this.nearerTrack(),i=this.index(dir)
    const route=this.service.routes[dir]
    if(i>=route.stops.length-1)return
    const f=this.frames(dir).find(r=>r.stop===i&&r.doors>.94)
    if(!f)return
    for(const d of M300_DOORS){
      const p=route.pose(f.s+d),dx=this.person.x-p.x,dz=this.person.z-p.z
      const across=(p.tz*dx-p.tx*dz)*(route.stops[i].side==='left'?1:-1)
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
    if(this.service.tapiola||this.mode!=='ride'||!this.train||this.train.stop===undefined||this.train.doors<.95||this.train.stop===this.route.stops.length-1)return false
    this.opening=true
    this.mode='drive'
    return true
  }
  alight(){
    const f=this.train
    if(!f||f.stop===undefined||f.speed!==0||f.doors<.94)return false
    this.station=this.route.stations[f.stop]
    const destination=this.islands.get(this.station)!.centre
    this.person={...this.person,x:destination[0],y:destination[1],z:destination[2]}
    this.place(f.stop,f.s)
    if(this.mode==='drive')this.dispatch.protect(this.route,f,this.clock,'alight')
    this.mode='walk'
    this.train=undefined
    return true
  }
  private berthTolerance(index:number){
    return berthTolerance(this.route.stations[index],this.direction,this.service.eastCabPractice)
  }
  toggleDoors(){
    const f=this.train
    if(this.mode!=='drive'||!f||f.speed!==0||f.stop===undefined)return false
    if(!this.opening&&Math.abs(f.s-this.route.stops[f.stop].s)>this.berthTolerance(f.stop))return false
    this.opening=!this.opening
    return true
  }
  frames(direction:DirectionId){
    const route=this.service.routes[direction]
    const returns=this.service.tapiola?.frames(this.clock,direction)??[]
    const rows=[...route.at(this.clock,this.changes).filter(f=>!returns.some(x=>x.run===f.run&&x.offset===f.offset)),...returns]
    const f=this.train
    if(!f||this.direction!==direction||this.mode!=='drive')return rows
    return [...rows.filter(row=>row.run.id!==f.run.id),f]
  }
  private usable(x:number,z:number){
    return this.footing(this.station,this.direction,x,z)==='clear'
  }
  private footing(station:Station,direction:DirectionId,x:number,z:number){
    const island=this.islands.get(station)!
    const [u,,v]=island.local([x,station.platform[0][1],z])
    if(this.eastern&&eastStation(station.id)){
      // The four-corner route envelope cannot stand in for the as-built
      // taper/edges, stair wells, floor height and both Itis islands.
      if(!this.eastern.platform(station.id,direction,[x,station.platform[0][1],z]))return 'outside'
      return island.obstacles.some(o=>(o.x-x)**2+(o.z-z)**2<(o.radius+.25)**2)?'blocked':'clear'
    }
    if(u<.55||u>island.length-.55||Math.abs(v)>island.half(u)-.45)return 'outside'
    if(station.platforms&&island.half(u)+(direction===0?v:-v)>3.95)return 'outside'
    const [px,,pz]=island.world([u,0,v])
    if(Math.hypot(px-x,pz-z)>.025)return 'outside'
    return island.obstacles.some(o=>(o.x-x)**2+(o.z-z)**2<(o.radius+.25)**2)?'blocked':'clear'
  }
  move(p:MetroWalker,dx:number,dz:number){
    const x=p.x+dx,z=p.z+dz
    if(!this.usable(x,z))return false
    if(this.eastern&&eastStation(this.station.id)&&
       !this.eastern.platform(this.station.id,this.direction,[p.x,p.y,p.z],[x,p.y,z]))return false
    p.x=x;p.z=z
    return true
  }
  private manual(f:MetroFrame,dt:number,input:JourneyInput){
    this.handle.brake=input.emergency?1:input.brake??0
    this.handle.power=this.handle.brake?0:input.power??0
    f.doors=clamp(f.doors+(this.opening?1:-1)*dt/doorSeconds,0,1)
    if(f.stop!==undefined){
      const wait=this.seconds(f,f.stop)
      if(this.opening||f.doors>0||f.stop===this.route.stops.length-1||!input.power||input.brake||input.emergency||wait>0)return
      f.next=f.stop+1
      f.stop=undefined
    }
    const last=this.route.stops.length-1
    const endS=this.route.stops[last].s
    const toEnd=Math.max(0,endS-f.s)
    const acceleration=input.emergency?-1.5:input.brake?-1.25*input.brake:input.power?1.12*input.power:-.045
    const at=f.s+dt*(f.speed+dt*1.12/2)
    // Protect the train ahead and the terminal boundary, never auto-serve
    // an intermediate platform. Treat the leader's current rear as a
    // stationary obstruction; the envelope opens as it moves away.
    const room=this.dispatch.clearance(this.route,f,this.clock)
    // Fit this tick's trapezoidal travel plus braking distance in the gap:
    // dt*(v0+v)/2 + v²/(2a) <= room. This avoids a last-frame brake spike.
    const half=1.12*dt/2
    const following=Math.max(0,Math.sqrt(half*half+2*1.12*Math.max(0,room-f.speed*dt/2))-half)
    const ceiling=Math.min(following,Math.sqrt(2*1.12*toEnd),this.route.speedCeiling(at),this.route.limit(f.s))
    const speed=Math.max(0,Math.min(ceiling,f.speed+dt*acceleration))
    const distance=dt*(speed+f.speed)/2
    if(toEnd<=Math.min(room,distance)+.005){
      f.speed=0;f.s=endS;f.stop=last;f.next=last
      this.station=this.route.stations[last]
      return
    }
    f.s+=Math.min(room,distance)
    f.speed=speed<1e-7?0:speed
    while(f.next<last&&f.s>this.route.stops[f.next].s+12)f.next++
    if(f.speed===0){
      const hit=this.route.stops.findIndex((stop,i)=>Math.abs(stop.s-f.s)<=this.berthTolerance(i))
      if(hit>=0){
        f.stop=hit
        f.next=Math.min(last,hit+1)
        this.station=this.route.stations[hit]
      }
    }
  }
  advance(dt:number,input:JourneyInput){
    if(!(dt>0&&Number.isFinite(dt)))return
    const steps=Math.ceil(60*dt),tick=dt/steps
    for(let k=0;k<steps;k++){
      this.clock+=tick
      const f=this.train
      if(this.eastWalk){
        this.eastWalk.step(this.person,input,tick)
        continue
      }
      if(this.access){
        this.access.step(this.person,input,tick)
        continue
      }
      if(!f){
        stepWalker(this.person,this.velocity,input,tick,this)
        continue
      }
      if(this.mode==='drive'){
        const previous=f.stop
        this.manual(f,tick,input)
        this.dispatch.protect(this.route,f,this.clock,previous===undefined&&f.stop!==undefined?'arrive':undefined)
      }else{
        this.train=this.route.sample(f.run,this.clock,f.offset,this.changes)
        const t=this.train
        if(t.stop!==undefined){
          this.station=this.route.stations[t.stop]
          if(t.stop===this.route.stops.length-1&&this.seconds(t,t.stop)<3.7)
            this.arrived=this.alight()
        }
      }
    }
  }
}
