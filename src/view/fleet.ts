import {runningTrain} from '../lahijuna/service.js'
import * as sm5 from '../lahijuna/interior.js'
import {createX34} from '../x34/index.js'
import {interiorCamera as shortCamera} from '../x34/camera.js'
import {aisle as shortAisle} from '../x34/interior.js'
import {sectionAt} from '../interior/index.js'
import {centres,occupied} from '../interior/layout.js'
import * as T from 'three'
import {fleetFor} from '../tram/livery.js'
import {createTram} from '../tram/index.js'
import {loadOperatorMark} from '../tram/finishes.js'
import {createLife,type Passenger} from '../life/index.js'
import {bodySections,type DutyRun} from '../core/duties.js'
import {displayService} from '../core/depot.js'
import {numberFor,type Session,type SessionTraffic,type Train} from '../core/session.js'
import type {Pose,Route,Routes} from '../core/route.js'
import type {Rider,Position} from '../interior/index.js'
import {valmetLine,type Stock} from '../core/stock.js'
import type {Service} from '../tram/index.js'
import {sectionPoint} from '../valmet/spec.js'
import {interiorCamera as restaurantCamera} from '../sparakoff/camera.js'
import {createTram as restaurantCar} from '../sparakoff/index.js'
import {interiorCamera} from '../valmet/camera.js'
import {aisle} from '../valmet/interior.js'

type Look={pitch:number,yaw:number}
interface Frame {
  time:number
  clock:number
  night:number
  weather:string
  season?:string
  contactHeight?(p:Position):number
}
type Car=ReturnType<typeof makeCar>
type Pooled=Car & {uid?:string,usedAt:number,posed?:boolean}
type Visible={entry:SessionTraffic,train:Car,pos:Pose,dist:number}

let kit:typeof import('../valmet/index.js')|undefined
export async function loadValmet(){
  kit??=await import('../valmet/index.js')
}

export {loadOperatorMark}
const q=new T.Quaternion(),tmp=new T.Vector3()
const otherRotation=new T.Quaternion()
export function aisleCamera(eye:T.Camera,tram:Car,p:Rider){
  if(tram.stock==='sm5'){
    const i=sm5.sectionAt(p.z),body=tram.sections[i].group
    body.localToWorld(eye.position.set(p.x,sm5.floorAt(p.z)+1.62,p.z-sm5.centres[i]))
    eye.rotation.set(p.pitch,-p.bearing,0,'YXZ')
    eye.quaternion.premultiply(body.getWorldQuaternion(q))
    return
  }
  if(tram.stock==='x34')return shortCamera(eye,tram,p)
  if(tram.stock==='sparakoff')return restaurantCamera(eye,tram,p)
  if(tram.stock==='valmet')return interiorCamera(eye,tram,p)
  const {i,f}=sectionAt(p.z)
  const a=tram.sections[i].group
  a.localToWorld(eye.position.set(p.x,1.98,p.z-centres[i]))
  a.getWorldQuaternion(q)
  if(f>0){
    const b=tram.sections[i+1].group
    b.localToWorld(tmp.set(p.x,1.98,p.z-centres[i+1]))
    eye.position.lerp(tmp,f)
    q.slerp(b.getWorldQuaternion(otherRotation),f)
  }
  eye.rotation.set(p.pitch,-p.bearing,0,'YXZ')
  eye.quaternion.premultiply(q)
}

export function makeCar(route:Route,detail:Service['detail']='high',number=638,stock:Stock='x54'){
  const destination=route.destination
  if(stock==='valmet'&&(!kit||!valmetLine(route.line)))throw Error('Valmet needs a prepared loop service')
  const service={line:route.line,destination,number,detail}
  const tram=stock==='sm5'?runningTrain(service):stock==='x34'?createX34(service):
    stock==='sparakoff'?restaurantCar({detail,destination}):
    stock==='valmet'&&kit?kit.createValmet(service):
    createTram({line:route.line,destination,fleetNumber:number,detail})
  const lengths=tram.sections.map(s=>s.length)
  function pose(s:number,state:Train|SessionTraffic,ctx:Frame,run?:Partial<Pick<DutyRun,'next'|'arrive'|'depart'>>|null){
    const sections='place' in tram?tram.place(route,s):bodySections(route,s,lengths,state.flip)
    if(!('place' in tram))for(let i=0;i<sections.length;i++){
      const p=sections[i],o=tram.sections[i].group
      o.position.set(p.x,p.y,p.z)
      o.rotation.set(p.pitch,p.yaw,0,'YXZ')
    }
    const direction='direction' in state?state.direction:1
    const next=route.stops[route.next(s,direction)]
    const contact='place' in tram?sectionPoint(sections[0],0,tram.spec.collector.z):sections[Math.floor(sections.length/2)]
    const activeRun=run!==undefined?run:('run' in state?state.run as Partial<Pick<DutyRun,'next'|'arrive'|'depart'>>:null)
    const shown=displayService(route,activeRun,state)
    tram.update({...state,night:ctx.night,reverse:(direction===-1)!==!!state.flip,
      doorSide:state.flip?-state.doorSide:state.doorSide,line:shown.line,destination:shown.destination,time:ctx.time,
      weather:ctx.weather,clock:ctx.clock,limit:route.pose(s).limit,
      wireHeight:ctx.contactHeight?.(contact)??5.5,
      nextStop:next.name,nextStopSV:next.name_sv,nextStopCode:next.code,distance:Math.abs(next.s-s)})
    tram.group.updateMatrixWorld()
    return sections
  }
  return {...tram,stock,pose,get route(){return route},setRoute(next:Route){route=next}}
}
export function cameraInCar(eye:T.Camera,tram:Car,view:string,look:Look,turn=false,seatIndex=3,touch=false,lift=0){
  if(tram.stock==='x34'&&'cabView' in tram){
    if(view==='cab')return tram.cabView(eye,look)
    if(view==='aisle')return shortCamera(eye,tram,shortAisle(0,Math.PI),-1,look)
    if(view==='saloon')return shortCamera(eye,tram,null,seatIndex,look)
  }
  if(tram.livery==='sparakoff'){
    if(view==='cab')return tram.cabView(eye,look)
    if(view==='aisle')return restaurantCamera(eye,tram,aisle(0,Math.PI),-1,look)
    if(view==='saloon')return restaurantCamera(eye,tram,null,seatIndex,look)
  }
  if(tram.livery==='valmet'){
    if(view==='cab')return tram.cabView(eye,look)
    if(view==='aisle')return interiorCamera(eye,tram,aisle(0,Math.PI),-1,look)
    if(view==='saloon')return interiorCamera(eye,tram,null,seatIndex,look)
  }
  const cab=view==='cab'
  const seat=view==='saloon'?tram.seats?.[seatIndex]:null
  const windowAngle=touch?1.42:1.13
  const position=seat?{
    section:seat.section,position:tmp.set(seat.x,1.56,seat.z-.07*seat.facing),
    yaw:(seat.facing===1?0:Math.PI)-Math.sign(seat.x)*seat.facing*(Math.abs(seat.x)>.7?windowAngle:.325)
  }:cab?tram.driverEye:tram.passengerEye
  const idx=turn&&cab?tram.sections.length-1:view==='aisle'?1:position.section
  const car=tram.sections[idx].group
  if(view==='aisle')eye.position.set(0,1.941,-.15)
  else eye.position.copy(position.position)
  if(cab)eye.position.y+=lift
  if(turn&&cab)eye.position.z*=-1
  car.localToWorld(eye.position)
  const yaw=(view==='aisle'?Math.PI:position.yaw)+(turn&&cab?Math.PI:0)
  const pitch=view==='aisle'?-.09:cab?(tram.stock==='sm5'?-.187:-.087):-.055
  eye.rotation.set(pitch+look.pitch-lift*1.35,yaw+look.yaw,0,'YXZ')
  eye.quaternion.premultiply(car.getWorldQuaternion(q))
}

export class Fleet{
  routes:Routes
  group:T.Group
  pool=new Map<string,Pooled[]>()
  visible:Visible[]=[]
  private using=new Set<Car>()
  private shadows=new WeakMap<Car,{casters:T.Mesh[];active:boolean}>()
  private current?:Car
  private tick=0
  private hadPassengers=false
  get player(){
    if(!this.current)throw Error('Missing player tram')
    return this.current
  }
  carriages:ReturnType<typeof createLife>
  passengers:Passenger[]=[]
  constructor(routes:Routes){
    this.routes=routes
    this.group=new T.Group()
    this.group.name='vaunut'
    this.carriages=createLife()
    // The street shadow map reuses old poses between updates. Moving riders
    // would cross their own stale shadows inside the carriage.
    this.carriages.setShadows(false)
    this.group.add(this.carriages.group)
  }
  setRoute(key:string,number=638,stock:Stock='x54'){
    if(this.current?.stock===stock&&this.player.fleetNumber===number&&(stock!=='sm5'||this.player.route.key===key)&&fleetFor(this.player.route.line)===fleetFor(this.routes[key].line)){
      this.player.setRoute(this.routes[key])
      return
    }
    this.current?.dispose()
    this.current=makeCar(this.routes[key],'high',number,stock)
    this.group.add(this.player.group)
  }
  addPassengers(tram:Car,selected?:number|null,showDriver=true){
    if(tram.stock==='sparakoff')return
    const people=this.passengers
    const n=tram.seats.length,seed=tram.fleetNumber*101
    if(showDriver&&tram.stock==='x34'&&n){
      const body=tram.sections[0].group
      tmp.copy(tram.driverEye.position)
      tmp.y-=1.18
      body.localToWorld(tmp)
      people.push({id:seed+314,x:tmp.x,y:tmp.y,z:tmp.z,yaw:body.rotation.y,speed:0,pose:'sit'})
    }
    for(let i=0;i<n;++i){
      const seat=tram.seats[i],body=tram.sections[seat.section].group
      if(i===selected||!occupied(tram.fleetNumber,i))continue
      tmp.set(seat.x,seat.floor??.38,seat.z)
      body.localToWorld(tmp)
      // Grade adds a tiny world-space vertical correction through localToWorld.
      people.push({id:i+315+seed,x:tmp.x,y:tmp.y,z:tmp.z,yaw:body.rotation.y+(seat.yaw??(seat.facing===1?0:Math.PI)),speed:0,pose:'sit'})
    }
  }

  warm(route:Route,stock:Stock='x54',count=2){
    if(stock==='valmet'||stock==='sparakoff'||stock==='sm5')return
    const stocks:Stock[]=fleetFor(route.line)==='city'?['x54','x34']:[stock]
    for(const s of stocks){
      const key='low/'+s+'/'+fleetFor(route.line)
      let cars=this.pool.get(key)
      if(!cars){cars=[];this.pool.set(key,cars)}
      while(cars.length<count){
        const num=s==='x34'?403+cars.length:638+cars.length
        const car=Object.assign(makeCar(route,'low',num,s),{usedAt:0,posed:false})
        car.group.visible=false
        cars.push(car)
        this.group.add(car.group)
      }
    }
  }
  update(game:Session,ctx:Frame,camera:T.Camera,posed=false,forward?:{x:number;z:number}|null,quality:0|1|2=2,mirror=false,deferSpawn=false){
    const inCar=!game.metroSurfaceActive&&(game.mode==='drive'||game.mode==='ride'||game.mode==='menu')
    this.player.group.visible=inCar
    if(this.player.livery==='sm5')this.player.inside(inCar&&['cab','saloon','aisle'].includes(game.view))
    this.passengers.length=0
    if(inCar){
      if(!posed)this.player.pose(game.train.s,game.train,ctx,game.mode==='ride'?game.ride?.run:null)
      this.addPassengers(this.player,game.view==='saloon'?game.seat:null,game.view!=='cab')
    }
    const here=camera.position
    const using=this.using
    using.clear()
    this.visible.length=0
    const maxDist=quality===0?260:quality===1?420:520
    const maxDist2=maxDist*maxDist
    const farPose2=quality===0?75*75:150*150
    const phase=this.tick++
    let spawned=0
    // Traffic owns physical separation. Comparing the centres in a straight
    // tangent frame loses an entire adjacent tram around tight bends.
    for(let ti=0;ti<game.traffic.length;ti++){
      const entry=game.traffic[ti]
      if(entry.uid===game.controlled||entry.uid===game.displaced)continue
      const route=this.routes[entry.key]
      const pos=route.pose(entry.s)
      const dx=pos.x-here.x,dz=pos.z-here.z
      const dist=dx*dx+dz*dz
      if(dist>maxDist2)continue
      if(forward&&!mirror&&dist>30*30&&dx*forward.x+dz*forward.z< -26)continue
      // Only the specific duty we just left owns the player's car.
      // Other cars on the same platform need independent articulated bodies.
      if((entry.stock==='sm5'||entry.stock==='x34'||entry.stock==='valmet'||entry.stock==='sparakoff')&&game.ownsParkedCar(entry)){
        const train=this.player
        train.setRoute(route)
        train.group.visible=true
        train.pose(entry.s,entry,ctx)
        this.addPassengers(train)
        this.visible.push({entry,train,pos,dist})
        continue
      }
      const detail=dist<100*100&&(game.mode==='walk'||game.metroSurfaceActive)?'high':'low'
      const stock=entry.stock??'x54'
      const key=stock==='sm5'?detail+'/sm5/'+route.key+'/'+numberFor(entry):detail==='high'?detail+'/'+stock+'/'+fleetFor(route.line)+'/'+numberFor(entry):detail+'/'+stock+'/'+fleetFor(route.line)
      let cars=this.pool.get(key)
      if(!cars){cars=[];this.pool.set(key,cars)}
      let train=cars.find(c=>c.uid===entry.uid&&!using.has(c))||cars.find(c=>!using.has(c))
      let fresh=false
      if(!train){
        if((deferSpawn||spawned>=1)&&dist>110*110)continue
        train=Object.assign(makeCar(route,detail,numberFor(entry),stock),{usedAt:ctx.time,posed:false})
        cars.push(train)
        this.group.add(train.group)
        fresh=true
        spawned++
      }
      const reassigned=train.uid!==entry.uid||!train.group.visible
      train.setRoute(route)
      train.usedAt=ctx.time
      train.uid=entry.uid
      using.add(train)
      train.group.visible=true
      let shadow=this.shadows.get(train)
      if(!shadow){
        const casters:T.Mesh[]=[]
        train.group.traverse(o=>{if(o instanceof T.Mesh&&o.castShadow)casters.push(o)})
        shadow={casters,active:true}
        this.shadows.set(train,shadow)
      }
      const wantShadow=dist<(quality===0?95*95:145*145)
      if(shadow.active!==wantShadow){
        shadow.active=wantShadow
        for(const mesh of shadow.casters)mesh.castShadow=wantShadow
      }
      if(fresh||reassigned||!train.posed||dist<farPose2||((phase+ti)&1)===0){
        train.pose(entry.s,entry,ctx)
        train.posed=true
      }
      if(detail==='high')this.addPassengers(train)
      this.visible.push({entry,train,pos,dist})
    }
    if(this.passengers.length||this.hadPassengers){
      this.carriages.update({...ctx,eye:here,people:this.passengers,cars:[]})
      this.hadPassengers=this.passengers.length>0
    }
    for(const [key,cars] of this.pool){
      for(let j=cars.length-1;j>=0;j--){
        const car=cars[j]
        if(using.has(car))continue
        car.group.visible=false
        if(car.usedAt>0&&Math.abs(ctx.time-car.usedAt)>90){car.dispose();cars.splice(j,1)}
      }
      if(!cars.length)this.pool.delete(key)
    }
  }
}
