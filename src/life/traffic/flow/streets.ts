import {complete,type Work} from '../../../core/works.js'
import type {Route} from '../../../core/route.js'
import {lengths} from '../../../vehicles/saloon/layout.js'
import {bodySections} from '../../../travel/duties.js'
import {bend,RunSection} from '../../../travel/service.js'
import type {RoadTram as Tram,RoadRoom} from '../../../travel/separation.js'
import {createClearance,trainBody} from '../clearance.js'
import {overlaps,createTrafficSteps,type createTraffic,type TrafficData,type Foreign} from '../index.js'
import {halves} from '../hitch.js'
import {beyond,type Body,Flow,type FlowCar} from './index.js'
import {Kerb} from './kerb.js'
import type {Tile} from '../../../town/ground/spatial.js'
import {createSite,reserveMotorway} from './site.js'
import type {Net} from './net.js'
import {Tracks,kerbed,type Track,type TrackTram} from './tracks.js'

interface Box {x:number;y:number;z:number;tx:number;tz:number;h:number;w:number}
interface User {id:number;p:Box;prev:Box;speed:number;turn?:number}
const EMPTY_BODIES:readonly Body[]=[],EMPTY_TRAMS:TrackTram[]=[]
const half:Readonly<Record<string,number>>={car:2.25,van:2.66,lorry:4.7,bus:6},flank:Readonly<Record<string,number>>={car:.95,van:1.02,lorry:1.25,bus:1.28}

/** The tracks of every tram line, one for each direction, with a point every four metres. */
export function tramTracks(routes:Readonly<Record<string,Route>>):Track[]{
  return Object.entries(routes).filter(([key])=>/^\d/.test(key)).map(([key,route])=>{
    const n=Math.ceil(route.length/4),t={key,x:new Float64Array(n+1),y:new Float64Array(n+1),z:new Float64Array(n+1),s:new Float64Array(n+1)}
    for(let i=0;i<=n;i++){
      const s=t.s[i]=route.length*i/n,{x,y,z}=route.pose(s)
      t.x[i]=x;t.y[i]=y;t.z[i]=z
    }
    return t
  })
}
/** The least seconds until a scheduled tram has to brake for a place ahead, by the speed signs and bends of its track.
 * A late tram keeps to them too. Drivers would otherwise wait a minute for one that winds round a terminal loop. */
export function trackPace(route:Route){
  const step=5,n=Math.ceil(route.length/step),time=new Float64Array(n+1),room=new Float64Array(n),pose={} as ReturnType<Route['pose']>
  for(let i=0;i<n;i++){
    let v=0
    for(const s of [i*step,Math.min(route.length,(i+1)*step)]){
      const {limit,curvature}=route.run(s,pose)
      v=Math.max(v,Math.min(limit/3.6,bend(route,s,curvature)))
    }
    time[i+1]=time[i]+step/(1.1*v);room[i]=1+v*v/2
  }
  // Where it has to begin to brake for a place, at the speed it has there. On slow points that is a few metres before.
  const brakes=new Int32Array(n)
  for(let i=0;i<n;i++){
    let k=i
    while(k>0&&k*step+room[k]>(i+1)*step)k--
    brakes[i]=k
  }
  const at=(s:number)=>{
    const u=Math.max(0,Math.min(n,s/step)),i=Math.min(n-1,Math.floor(u))
    return time[i]+(u-i)*(time[i+1]-time[i])
  }
  const brake=(to:number)=>{
    let k=brakes[Math.max(0,Math.min(n-1,Math.floor(to/step)))]
    while(k>0&&k*step+room[k]>to)k--
    return Math.min((k+1)*step,to-room[k])
  }
  return Object.assign((from:number,to:number)=>at(Math.max(from,brake(to)))-at(from),{brake})
}
/** The ground that a car covers. A lorry with a trailer covers two boxes. */
export function covers(car:Pick<FlowCar,'x'|'y'|'z'|'yaw'|'type'>&{bend?:number}):Box[]{
  if(car.type==='artic')return halves(car).map(b=>({x:b.x,y:car.y,z:b.z,tx:b.tx,tz:b.tz,h:b.h,w:1.28}))
  return [{x:car.x,y:car.y,z:car.z,tx:-Math.sin(car.yaw),tz:-Math.cos(car.yaw),h:half[car.type],w:flank[car.type]}]
}
/** Every road user on every road, and how far they let the trams drive. */
export class Streets {
  private readonly through=(id:number,rider?:number)=>this.flow.through(Math.floor(id/2),rider)
  private readonly rider=(id:number)=>this.flow.cyclistAhead(Math.floor(id/2))
  readonly room:RoadRoom
  private users:User[]=[]
  readonly stopped:Box[]=[]
  private readonly clearance
  private bodies:Body[]=[]
  /** Whoever else stands or walks on the roads, for the next step. */
  others:readonly Body[]=[]
  readonly kerb
  constructor(readonly flow:Flow,private readonly routes:Record<string,Route>,readonly cycles?:ReturnType<typeof createTraffic>,tiles:ReadonlyMap<string,Tile>=new Map()){
    this.kerb=new Kerb(flow,{tiles})
    flow.tracks=new Tracks(tramTracks(routes))
    this.clearance=createClearance<User,Route>(routes,lengths,bodySections,overlaps,a=>a.p)
    this.room=(t,dir=1)=>{
      const code=t.key.charCodeAt(0)
      let limit=Infinity
      if(dir>0&&code>=48&&code<=57){
        const front=t.s+this.half(t)
        limit=Math.max(0,this.flow.limit(t.key,front)-front)
      }
      return Math.min(cycles?cycles.room(t,dir):Infinity,this.clearance.room(t,dir),limit)
    }
    if(cycles){
      this.room.claim=cycles.room.claim
      this.room.yielding=cycles.room.yielding
    }
  }
  private body({key,s,stock='x54',flip}:Tram){return trainBody(this.routes[key],s,stock,flip)}
  private readonly halfs:Record<string,number>=Object.create(null) as Record<string,number>
  /** Half the length of a tram. */
  half(t:Pick<Tram,'key'|'s'|'stock'|'flip'>){
    const stock=t.stock??'x54'
    let h=this.halfs[stock]
    if(h===undefined)this.halfs[stock]=h=this.body(t).spec.lengths.reduce((a,b)=>a+b)/2
    return h
  }
  scale(detail:number,mobile:boolean){
    // Settlement used to finish in the first tick. Keep its original catchment
    // and density until all fifty ticks have run, even across several frames.
    if(this.flow.starting)return
    const reach=[{fast:480,street:215},{fast:720,street:290},{fast:900,street:330}][detail],scale=mobile?.75:1
    this.flow.reach={fast:reach.fast*scale,street:reach.street*scale}
    this.flow.strength=[.7,1,1.25][detail]*(mobile?.8:1)
  }
  visible(clock:number,focus:{x:number;z:number},underground?:Set<number>){
    return [...this.flow.visible(clock,focus.x,focus.z,0,Infinity,underground),...this.cycles?.update({dt:0,clock,focus,limit:Infinity,range:320})??[]]
  }
  waitingFor(id:number){return this.flow.waitingFor(id)}
  /** A stopped rider needs room for both wheels beside the queue and oncoming traffic. */
  clearForBike(at:{x:number;y:number;z:number}){
    for(const {p,speed} of this.users){
      const dx=at.x-p.x,dz=at.z-p.z
      if(Math.abs(at.y-p.y)>2.6||Math.abs(dx*p.tz-dz*p.tx)>p.w+.93+.5)continue
      const ahead=dx*p.tx+dz*p.tz
      if(ahead>=-p.h-1&&ahead<=p.h+Math.max(12,speed*2))return false
    }
    return true
  }
  /** Who stands in front of a tram. */
  blocker(t:Tram,dir=1){const id=this.clearance.blocker(t,dir)?.id;return id===undefined?this.cycles?.blocker(t,dir):Math.floor(id/2)}
  begin(){this.kerb.begin();this.others=[];this.cycles?.around([]);this.cycles?.begin();this.flow.begin();this.users=[];this.stopped.length=0;this.clearance.refresh([])}
  inspect(focus:{x:number;z:number},radius:number){
    return this.users.map(u=>u.p).filter(p=>(p.x-focus.x)**2+(p.z-focus.z)**2<=radius**2)
  }
  private readonly legs=new Map<string,RunSection>()
  private readonly paces=new Map<string,ReturnType<typeof trackPace>>()
  private readonly poseScratch={} as ReturnType<Route['pose']>
  private readonly prevUsers=new Map<number,Box>()
  // A tram ahead of its timetable drives slowly to the next stop. It can be late there, but not early, and neither
  // can it be on the way. So its driving plan tells drivers how long they have.
  private plan(tram:TrackTram,route:Route,index:number,run:Tram['run'],shift:number){
    const free=this.paces.get(tram.key),left=run?.depart?.[index-1],there=run?.arrive?.[index],from=route.stops[index-1],to=route.stops[index]
    if(!free||left===undefined||there===undefined||run?.driven?.[index-1]||!from||!(there>left)||tram.s<from.s)return
    const key=tram.key+' '+index,here=tram.s
    let leg=this.legs.get(key)
    if(!leg)this.legs.set(key,leg=new RunSection(route,from.s,to.s,1.5,from.edge,to.edge))
    const section=leg
    tram.pace=(a,b)=>a===here&&b<=to.s?Math.max(free(a,b),left+shift+section.timeAt(free.brake(b),there-left)):free(a,b)
  }
  advance(dt:number,trams:readonly Tram[],focus:{x:number;z:number}={x:0,z:0},clock=0){
    const flowIdle=this.flow.idleAt(clock,focus.x,focus.z)
    let near:TrackTram[]
    if(flowIdle){
      near=EMPTY_TRAMS
    }else{
      // A driver on a fast road can commit to a long crossing before either vehicle is in street view.
      const forecastR=this.flow.reach.fast+beyond,forecast=forecastR**2,far=(this.flow.reach.street+beyond+40)**2
      near=[]
      // Flow.catchUp retains the bodies array across suspended underground steps, so pass a fresh array each step.
      this.bodies=[...this.others]
      for(const t of trams){
        const route=this.routes[t.key],code=t.key.charCodeAt(0)
        if(code<48||code>57||!route)continue
        if(route.beyond(t.s,focus.x,focus.z,forecastR))continue
        const p=route.pose(t.s,0,this.poseScratch),speed=Math.abs(t.speed??0)
        const distance=(p.x-focus.x)**2+(p.z-focus.z)**2
        if(distance>forecast)continue
        const stop=t.stop??-1,current=stop>=0&&speed===0
        const index=current?stop:route.next(t.s),next=route.stops[index]
        const tram:TrackTram={key:t.key,s:t.s,speed,top:14,half:this.half(t),doors:!!t.doors}
        // A player at the controls can drive faster than the signs say.
        if(!t.own){
          let pace=this.paces.get(t.key)
          if(!pace)this.paces.set(t.key,pace=trackPace(route))
          tram.pace=pace
        }
        if(!t.own&&next&&(current||next.s>t.s+4)){
          tram.halt=current?t.s:next.s
          const depart=t.service?t.service.run.depart:!t.parked&&!t.run?.through&&!t.run?.layover&&t.offset!==undefined?t.run?.depart:undefined
          const offset=t.service?t.service.offset:t.offset
          const departure=depart?.[index]
          if(offset!==undefined&&departure!==undefined)tram.depart=departure+offset-clock
          if(!current&&depart&&offset!==undefined)this.plan(tram,route,index,t.service?.run??t.run,offset-clock)
        }
        near.push(tram)
        if(distance>far)continue
        if(!speed&&!t.doors&&this.clearance.room(t)<=.1){
          const car=this.clearance.blocker(t)
          if(car)tram.queuedBehind=Math.floor(car.id/2)
        }
        // Section by section, since a tram in a bend is anything but straight.
        // A tram driven from the other cab still follows its route forwards.
        const {parts,spec}=this.body(t),forward=t.flip?1:-1
        for(const [i,b] of parts.entries())this.bodies.push({x:b.x,y:b.y,z:b.z,tx:forward*Math.sin(b.yaw),tz:forward*Math.cos(b.yaw),h:spec.lengths[i]/2,w:spec.width/2,speed,tram:true,uid:t.uid,waitingFor:tram.queuedBehind})
      }
    }
    if(this.cycles){
      const trains=this.flow.waitingForRider?trams.map(t=>{
        // The tram can stop short of the car's braking limit. Its first
        // blocker still has to clear, even with room left to roll forward.
        if(t.speed||t.doors)return t
        const car=this.clearance.blocker(t)
        const clearing=car&&this.flow.cyclistAhead(Math.floor(car.id/2))
        return clearing===undefined?t:{...t,clearing}
      }):trams
      this.cycles.advance(dt,trains,focus,clock)
      // A cyclist still reacting to cars must also be visible to their drivers.
      if(!flowIdle)this.cycles.cyclists(bike=>this.bodies.push(bike))
    }
    this.flow.advance(clock,focus.x,focus.z,flowIdle?EMPTY_BODIES:this.bodies,near)
    if(!flowIdle)this.kerb.update(clock,focus)
    const was=this.prevUsers
    was.clear()
    for(let i=0;i<this.users.length;i++){const u=this.users[i];was.set(u.id,u.p)}
    const vis=this.flow.visible(clock,focus.x,focus.z,beyond,this.flow.reach.street+beyond)
    const nextUsers:User[]=[]
    this.stopped.length=0
    for(let i=0;i<vis.length;i++){
      const car=vis[i],speed=car.speed
      if(car.type==='artic'){
        const parts=halves(car)
        for(let j=0;j<parts.length;j++){
          const b=parts[j],p:Box={x:b.x,y:car.y,z:b.z,tx:b.tx,tz:b.tz,h:b.h,w:1.28},id=car.id*2+j
          nextUsers.push({id,p,prev:was.get(id)??p,speed,turn:car.turn})
          if(speed<.1)this.stopped.push(p)
        }
      }else{
        const p:Box={x:car.x,y:car.y,z:car.z,tx:-Math.sin(car.yaw),tz:-Math.cos(car.yaw),h:half[car.type],w:flank[car.type]},id=car.id*2
        nextUsers.push({id,p,prev:was.get(id)??p,speed,turn:car.turn})
        if(speed<.1)this.stopped.push(p)
      }
    }
    this.users=nextUsers
    this.clearance.refresh(this.users)
    if(this.cycles){
      const checkRider=this.flow.waitingForRider
      const around:Foreign[]=[]
      for(let i=0;i<nextUsers.length;i++){
        const {id,p,speed,turn}=nextUsers[i]
        around.push({x:p.x,y:p.y,z:p.z,tx:p.tx,tz:p.tz,h:p.h,w:p.w,id,speed,turn,through:this.through,rider:this.rider,waitingFor:checkRider?this.flow.riderAhead(Math.floor(id/2)):undefined})
      }
      for(const rider of this.others)if(rider.cycle&&rider.id!==undefined)
        around.push({x:rider.x,y:rider.y,z:rider.z,tx:rider.tx,tz:rider.tz,h:rider.h,w:rider.w,id:rider.id,speed:rider.speed,waitingFor:undefined})
      this.cycles.around(around)
    }
  }
}


/** Only cyclists follow the separate paths. */
export const createStreets=(...args:Parameters<typeof createStreetsSteps>)=>complete(createStreetsSteps(...args))
export function* createStreetsSteps(net:Net,data:TrafficData,routes:Record<string,Route>,ground:Parameters<typeof createSite>[0],land:Parameters<typeof createSite>[1]):Work<Streets>{
  reserveMotorway(net,ground)
  const flow=new Flow(net,{...createSite(ground,land),track:kerbed(data.kerbs)})
  ground.parking=flow.parking
  yield
  const cycles=yield* createTrafficSteps({version:data.version,modes:{cycle:data.modes.cycle}},ground,routes)
  return new Streets(flow,routes,cycles,ground.tiles)
}
