import * as T from 'three'
import {createTram} from '../tram/index.js'
import {loadOperatorMark} from '../tram/finishes.js'
import {createLife} from '../life/index.js'
import {clamp,mix} from '../core/route.js'

export {loadOperatorMark}
const v=new T.Vector3(),q=new T.Quaternion(),tmp=new T.Vector3()
const r=code=>((Math.imul(Math.imul(code|0,1831565813)^0x62a55f57,0x45d9f3b)>>>0)%13111)/13111
const numbers=[638,639,640,641,642,643,644,645,646,647]
export function makeCar(route,detail='high',number=638){
  const destination=route.key==='12-0'?'Laajasalo':'Rautatientori'
  const tram=createTram({line:route.line,destination,fleetNumber:number,detail})
  const lengths=tram.sections.map(s=>s.length)
  function pose(s,state,ctx){
    const sections=route.sections(s,lengths)
    for(let i=0;i<sections.length;i++){
      const p=sections[i],o=tram.sections[i].group
      o.position.set(p.x,p.y,p.z)
      o.rotation.set(p.pitch,p.yaw,0,'YXZ')
    }
    const next=route.stops[route.next(s,state.direction)]
    tram.update({...state,night:ctx.night,reverse:state.direction===-1,time:ctx.time,
      weather:ctx.weather,clock:ctx.clock,limit:route.pose(s).limit,
      nextStop:next.name,distance:Math.abs(next.s-s)})
    tram.group.updateMatrixWorld()
    return sections
  }
  return {...tram,pose,route}
}
export function cameraInCar(eye,tram,view,look,turn=false){
  const cab=view==='cab'
  const position=cab?tram.driverEye:tram.passengerEye
  const idx=turn&&cab?tram.sections.length-1:view==='aisle'?1:position.section
  const car=tram.sections[idx].group
  if(view==='aisle')eye.position.set(0,1.941,-.15)
  else eye.position.copy(position.position)
  if(turn&&cab)eye.position.z*=-1
  car.localToWorld(eye.position)
  const yaw=(view==='aisle'?Math.PI:position.yaw)+(turn&&cab?Math.PI:0)
  const pitch=view==='aisle'?-.09:cab?-.087:-.055
  eye.rotation.set(pitch+look.pitch,yaw+look.yaw,0,'YXZ')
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
    if(this.player&&this.player.route.key===key&&this.player.fleetNumber===number)return
    this.player?.dispose()
    this.player=makeCar(this.routes[key],'high',number)
    this.group.add(this.player.group)
  }
  setPassengers(tram,ctx,view){
    const detailed=['saloon','aisle','cab'].includes(view)
    const car=tram.sections[0].group
    const people=this.passengers
    people.length=0
    // Seats are arranged in facing pairs defined by the X54 saloon template.
    if(detailed||view==='exterior'){
      for(const [section,x,z,turn,id] of [[0,-.87,-1.084,1,1],[0,-.86,-.278,-1,42],[0,.91,1.652,-1,35],
        [1,-.82,-.889,-1,36],[1,.87,.889,1,49],[1,.87,1.69,-1,32],[2,-.92,-1.977,-1,14],[3,-.89,-1.69,1,23],
        [3,.78,1.69,-1,34],[4,.926,.278,1,72],[4,-.926,-1.652,1,87]]){
        const body=tram.sections[section]?.group
        if(!body)continue
        tmp.set(x,.375,z)
        body.localToWorld(tmp)
        people.push({id:id+300,x:tmp.x,y:tmp.y,z:tmp.z,yaw:body.rotation.y+(turn===1?0:Math.PI),speed:0,pose:'sit'})
      }
    }
    this.carriages.update({...ctx,people,cars:[]})
  }

  update(game,ctx,camera){
    const inCar=game.mode==='drive'||game.mode==='ride'||game.mode==='menu'
    this.player.group.visible=inCar
    this.carriages.group.visible=inCar
    if(inCar){
      this.player.pose(game.train.s,game.train,ctx)
      this.setPassengers(this.player,ctx,game.view)
    }
    const here=camera.position
    const using=new Set()
    this.visible=[]
    const playerRoute=this.player.route
    const carPos=inCar?playerRoute.pose(game.train.s):null
    for(const entry of game.traffic){
      if(entry.uid===game.controlled||entry.uid===game.displaced)continue
      const route=this.routes[entry.key]
      const pos=route.pose(entry.s)
      const dist=(pos.x-here.x)**2+(pos.z-here.z)**2
      if(dist>753*753)continue
      if(inCar&&Math.abs(pos.y-carPos.y)<4){
        const x=pos.x-carPos.x,z=pos.z-carPos.z
        const along=x*carPos.tx+z*carPos.tz,across=z*carPos.tx-x*carPos.tz
        if(Math.abs(along)<36&&Math.abs(across)<2.57)continue
      }
      const detail=dist<100*100&&game.mode==='walk'?'high':'low'
      const key=entry.key+'/'+detail
      let cars=this.pool.get(key)
      if(!cars){cars=[];this.pool.set(key,cars)}
      let train=cars.find(c=>c.uid===entry.uid&&!using.has(c))||cars.find(c=>!using.has(c))
      if(!train){
        train=makeCar(route,detail,numbers[1+Math.round(r(entry.run.start)*8)])
        cars.push(train)
        this.group.add(train.group)
      }
      train.uid=entry.uid
      using.add(train)
      train.group.visible=true
      train.pose(entry.s,entry,ctx)
      this.visible.push({entry,train,pos,dist})
    }
    for(const cars of this.pool.values())for(const car of cars)if(!using.has(car))car.group.visible=false
  }
}
