import {sectionAt} from '../interior/index.js'
import {centres,occupied} from '../interior/layout.js'
import * as T from 'three'
import {fleetFor} from '../tram/livery.js'
import {createTram} from '../tram/index.js'
import {loadOperatorMark} from '../tram/finishes.js'
import {createLife} from '../life/index.js'
import {bodySections} from '../core/duties.js'
import {numberFor} from '../core/session.js'

export {loadOperatorMark}
const q=new T.Quaternion(),tmp=new T.Vector3()
const otherRotation=new T.Quaternion()
export function aisleCamera(eye,tram,p){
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

export function makeCar(route,detail='high',number=638){
  const destination=route.destination
  const tram=createTram({line:route.line,destination,fleetNumber:number,detail})
  const lengths=tram.sections.map(s=>s.length)
  function pose(s,state,ctx){
    const sections=bodySections(route,s,lengths,state.flip)
    for(let i=0;i<sections.length;i++){
      const p=sections[i],o=tram.sections[i].group
      o.position.set(p.x,p.y,p.z)
      o.rotation.set(p.pitch,p.yaw,0,'YXZ')
    }
    const next=route.stops[route.next(s,state.direction)]
    tram.update({...state,night:ctx.night,reverse:(state.direction===-1)!==!!state.flip,
      doorSide:state.flip?-state.doorSide:state.doorSide,line:route.line,destination:route.destination,time:ctx.time,
      weather:ctx.weather,clock:ctx.clock,limit:route.pose(s).limit,
      wireHeight:ctx.contactHeight?.(sections[Math.floor(sections.length/2)])??5.5,
      nextStop:next.name,distance:Math.abs(next.s-s)})
    tram.group.updateMatrixWorld()
    return sections
  }
  return {...tram,pose,get route(){return route},setRoute(next){route=next}}
}
export function cameraInCar(eye,tram,view,look,turn=false,seatIndex,touch=false,lift=0){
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
  const pitch=view==='aisle'?-.09:cab?-.087:-.055
  eye.rotation.set(pitch+look.pitch-lift*1.35,yaw+look.yaw,0,'YXZ')
  eye.quaternion.premultiply(car.getWorldQuaternion(q))
}

export class Fleet{
  constructor(routes){
    this.routes=routes
    this.group=new T.Group()
    this.group.name='vaunut'
    this.pool=new Map()
    this.visible=[]
    this.player=null
    this.carriages=createLife()
    this.group.add(this.carriages.group)
    this.passengers=[]
    this.populated=false
  }
  setRoute(key,number=638){
    if(this.player?.fleetNumber===number&&fleetFor(this.player.route.line)===fleetFor(this.routes[key].line)){
      this.player.setRoute(this.routes[key])
      return
    }
    this.player?.dispose()
    this.player=makeCar(this.routes[key],'high',number)
    this.group.add(this.player.group)
  }
  addPassengers(tram,selected){
    const people=this.passengers
    const n=tram.seats.length,seed=tram.fleetNumber*101
    for(let i=0;i<n;++i){
      const seat=tram.seats[i],body=tram.sections[seat.section].group
      if(i===selected||!occupied(tram.fleetNumber,i))continue
      tmp.set(seat.x,.38,seat.z)
      body.localToWorld(tmp)
      // Grade adds a tiny world-space vertical correction through localToWorld.
      people.push({id:i+315+seed,x:tmp.x,y:tmp.y,z:tmp.z,yaw:body.rotation.y+(seat.facing===1?0:Math.PI),speed:0,pose:'sit'})
    }
  }

  update(game,ctx,camera,posed=false){
    const inCar=game.mode==='drive'||game.mode==='ride'||game.mode==='menu'
    this.player.group.visible=inCar
    this.passengers.length=0
    if(inCar){
      if(!posed)this.player.pose(game.train.s,game.train,ctx)
      this.addPassengers(this.player,game.view==='saloon'?game.seat:null)
    }
    const here=camera.position
    const using=new Set()
    this.visible=[]
    // Traffic owns physical separation. Comparing the centres in a straight
    // tangent frame loses an entire adjacent tram around tight bends.
    for(const entry of game.traffic){
      if(entry.uid===game.controlled||entry.uid===game.displaced)continue
      const route=this.routes[entry.key]
      const pos=route.pose(entry.s)
      const dist=(pos.x-here.x)**2+(pos.z-here.z)**2
      if(dist>753*753)continue
      const detail=dist<100*100&&game.mode==='walk'?'high':'low'
      const key=detail+'/'+fleetFor(route.line)+'/'+numberFor(entry)
      let cars=this.pool.get(key)
      if(!cars){cars=[];this.pool.set(key,cars)}
      let train=cars.find(c=>c.uid===entry.uid&&!using.has(c))||cars.find(c=>!using.has(c))
      if(!train){
        train=makeCar(route,detail,entry.number??numberFor(entry))
        cars.push(train)
        this.group.add(train.group)
      }
      train.setRoute(route)
      train.usedAt=ctx.time
      train.uid=entry.uid
      using.add(train)
      train.group.visible=true
      train.pose(entry.s,entry,ctx)
      if(detail==='high')this.addPassengers(train)
      this.visible.push({entry,train,pos,dist})
    }
    this.carriages.update({...ctx,people:this.passengers,cars:[]})
    for(const [key,cars] of this.pool){
      for(let j=cars.length-1;j>=0;j--){
        const car=cars[j]
        if(using.has(car))continue
        car.group.visible=false
        if(Math.abs(ctx.time-car.usedAt)>36){car.dispose();cars.splice(j,1)}
      }
      if(!cars.length)this.pool.delete(key)
    }
  }
}
