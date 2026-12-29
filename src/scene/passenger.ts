import {isTrain} from '../vehicles/train-type.js'
import {Euler, Vector3, Quaternion, type PerspectiveCamera} from 'three'
import {angle, clamp, mix, smooth} from '../core/route.js'
import {glide,hurry} from '../core/glide.js'
import type {Stock} from '../vehicles/stock.js'
import type {Session} from '../travel/session.js'
import type {Rider} from '../vehicles/saloon/index.js'
import {occupied,type Door as Opening} from '../vehicles/saloon/layout.js'
import {aisleCamera} from './fleet.js'
import type {CameraCar} from './lens.js'

// x and z are continuous saloon coordinates. Drop is measured down from
// the local standing eye, including the moving floor of the Valmet stairs.
interface Point {x:number; z:number; drop:number}
interface Eye extends Rider, Point {}
type View='walk'|'aisle'|'saloon'|'cab'
interface Stop extends Point {time:number}
interface Door extends Opening {yaw:number; entryOffset?:number}

const up=new Vector3(),rotation=new Quaternion(),turned=new Euler()
const eyeAt=new Vector3(),gaze=new Quaternion()
// Clear metres behind the driver's eye. Glass closes the other cabs, so there
// the eye only turns and sinks into the seat, on the driver's side of it.
const cabRoom:Partial<Record<Stock,number>>={sparakoff:.45,sm2:1.2,sm4:1.5,sm5:2,sm7:2}
const sink=.12
// A seat farther away than this starts from the aisle near it.
const nearby=2.5
const laneAt=(door:Door)=>door.z+(door.entryOffset??0)
function project(camera:PerspectiveCamera,car:CameraCar,p:Eye,door?:Door){
  if(door&&p.x*door.side>=.98){
    // Outside the threshold the eye follows the platform. Project from
    // this door's sill even when approaching from beside the high deck.
    const z=laneAt(door)
    aisleCamera(camera,car,{...p,z})
    car.sections[door.section].group.getWorldQuaternion(rotation)
    camera.position.addScaledVector(up.set(0,0,1).applyQuaternion(rotation),p.z-z)
  }else aisleCamera(camera,car,p)
  // Remove local pitch before applying the section's vertical offset.
  if(p.drop)camera.position.addScaledVector(
    up.set(0,Math.cos(p.pitch),-Math.sin(p.pitch)).applyQuaternion(camera.quaternion),-p.drop)
}

/** Metres that a passenger at a tram window sits back when the next seat is free. The frame, the poles and the seats around are in the picture then. */
const BACK=.42
const windowSeat=({interior:{seats},seat,stock}:Session)=>{
  const s=seats[seat]
  return stock!=='sparakoff'&&!isTrain(stock)&&!('fold' in s&&s.fold)&&Math.abs(s.x)>.7
}
/** Whether nobody sits where that takes the eye. */
function roomy({interior:{seats},number,seat}:Session){
  const s=seats[seat],next=seat-Math.sign(s.x)
  return !(seats[next]?.section===s.section&&Math.abs(seats[next].z-s.z)<.2&&Math.abs(seats[next].x-s.x)<.6&&occupied(number,next))
}
/** How far they turn to the glass from there, in radians. Where a window post would be in the middle of the view, they look past it. */
function outward({stock,interior:{centres,seats},seat}:Session){
  const {x,z,section,facing}=seats[seat],along=(z-centres[section])*facing,end=section===0||section===4
  const by=(...places:number[])=>places.some(place=>Math.abs(along-place)<.1)
  if(stock==='x34')return section===2&&by(2.71,3.22)?1.34:1.24
  if(stock==='valmet')return (x<0?section===1&&by(1.21):section===0?by(-.69,.8):section===2&&by(-1.72,-.24))?.94:1.28
  return end&&by(-1.65)?1.34:by(end?.28:.89)?.94:1.12
}

function seatEye(g:Session,yaw:number,pitch:number,touch:boolean):Eye{
  const s=g.interior.seats[g.seat],side=Math.sign(s.x),glass=windowSeat(g),back=glass&&roomy(g)?BACK:0
  if(g.stock==='sparakoff'||g.stock==='x34'){
    const {pose}=g.interior,p=pose(null,g.seat)!
    const standing=pose({x:p.x,z:p.z,bearing:0,pitch:0})!
    return {x:p.x-side*back,z:p.z,drop:standing.y-p.y,pitch:p.pitch+pitch,
      bearing:glass?(s.facing===1?0:-Math.PI)+side*s.facing*outward(g)-yaw:-p.yaw-yaw}
  }
  const valmet=g.stock==='valmet'
  const native=g.interior.pose(null,g.seat)
  const forward=s.facing===1?0:Math.PI
  // The sideways folding seats already face the opposite door.
  if(native&&'fold' in s&&s.fold)return {x:native.x,z:native.z,drop:.41,
    bearing:-native.yaw-yaw,pitch:native.pitch+pitch}
  if(isTrain(g.stock)){
    const window=Math.abs(s.x)>1
    return {x:s.x,z:s.z-.074*s.facing,drop:.44,
      bearing:-forward+side*s.facing*(window?1.18:-.29)-yaw,pitch:-.066+pitch}
  }
  const window=Math.abs(s.x)>.7
  const first=s.z===g.interior.seats[0].z
  const local=s.z-g.interior.centres[s.section]
  const joint=!valmet&&(s.section===1||s.section===3)&&
    local*s.facing< -1.6
  // An aisle seat facing a bellows partition sees the next section by
  // looking slightly IN towards the aisle. Keep the same facing sign.
  let turn=joint?-.38:valmet?0:.325
  let z=native?.z??s.z-.07*s.facing
  if(window){
    // Leave the near jamb behind the central field of view. Sit back
    // over the cushion at the X54's short end and articulation windows.
    turn=touch?1.46:valmet?1.36:1.34
    if(!valmet){
      z=s.z+.035*s.facing
      // The dotted livery arc crosses the second pane at each cab end.
      if((s.section===0||s.section===4)&&Math.abs(local)<.4){
        z=s.z-.155*s.facing
        turn=1.27
      }
    }else if(s.section===2&&side>0){
      // The rear panes have a different pitch to the cushions. Look
      // ahead of the +1.137 m mullion, behind the one at -.477 m.
      if(Math.abs(local-1.137)<.15)turn=.81
      if(Math.abs(local+.477)<.3)turn=1.49
    }
    if(back&&!touch)turn=outward(g)
  }else if(first){
    // If both preferred windows are occupied, the first free seat can
    // be on the aisle. Lean forward enough to see past a neighbour.
    const neighbour=g.seat+side
    if(occupied(g.number,neighbour))z=s.z-.21*s.facing
    turn=1.41
  }
  return {x:s.x-side*back,z,drop:valmet?.41:.42,bearing:-forward+side*s.facing*turn-yaw,
    pitch:(native?.pitch??-.055)+pitch}
}

function platformEye(g:Session,car:CameraCar,d:Door,world:Vector3,bearing:number,pitch:number):Eye{
  const p=car.sections[d.section].group.worldToLocal(world.clone())
  const rider={x:p.x,z:p.z+g.interior.centres[d.section],bearing:bearing+d.yaw,pitch}
  return {...rider,drop:(g.interior.pose({...rider,z:laneAt(d)})?.y??p.y)-p.y}
}

// Travel to the aisle at head clearance before changing rows. Build once
// per action. Each frame samples the current section transforms, never a
// chord between two world positions on a moving or articulated vehicle.
class Move{
  stops:Stop[]=[]
  time=0
  elapsed=0
  bearing:number
  pitch:number
  constructor(from:Eye,to:Eye,lane:(z:number)=>number,readonly fovDelta:number,door?:Door,board=false){
    this.bearing=angle(to.bearing,from.bearing)
    this.pitch=from.pitch-to.pitch
    const add=(point:Point,duration?:number)=>{
      const last=this.stops.at(-1)
      if(last){
        const distance=Math.hypot(last.x-point.x,last.z-point.z,last.drop-point.drop)
        if(distance<.015)return
        this.time+=duration??(.07+distance*.38)
      }
      this.stops.push({...point,time:this.time})
    }
    const aisle=(p:Point)=>({x:lane(p.z),z:p.z,drop:0})
    // Finish standing as we step inward, below the X54 side sign.
    // The highest seated head is still below the eye at this point.
    const upright=(p:Point)=>({...p,drop:Math.min(p.drop,.09)})
    add(from)
    if(door){
      const outer=board?from:to,inner=board?to:from
      const lane=board?inner.z:laneAt(door)
      const sill={x:door.side*.99,z:lane,drop:0}
      const outside={...sill,x:door.side*1.53,drop:outer.drop}
      const aligned=Math.abs(outer.z-lane)<.13&&Math.abs(outer.x)<1.9
      if(board){
        if(!aligned)add(outside)
        add(to,.26)
      }else{
        if(inner.drop>0)add(upright(inner),.21)
        const inOpening=inner.x*door.side>.75&&Math.abs(inner.z-door.z)<door.width/2-.14
        if(!inOpening&&Math.abs(inner.z-lane)>.15){
          add(aisle(inner))
          add(aisle(sill))
        }
        add(sill)
        // Keep lateral walking input outside the jamb until past the leaves.
        add(outside,.23)
        add(to,aligned?.14:undefined)
      }
    }else{
      const across=Math.abs(from.z-to.z)>.13
      if(from.drop>0)add(upright(from),.21)
      if(across){
        add(aisle(from))
        add(aisle(to))
      }
      add(upright(to))
      add(to,.22)
    }
    const pace=hurry(this.time)
    this.time/=pace
    for(const p of this.stops)p.time/=pace
  }
  sample(to:Eye,dt:number):Eye|null{
    this.elapsed+=dt
    if(this.elapsed>=this.time-1e-8)return null
    const i=this.stops.findIndex(p=>p.time>this.elapsed)
    const a=this.stops[i-1],b=this.stops[i]
    const end=i===this.stops.length-1?to:b
    const f=smooth((this.elapsed-a.time)/(b.time-a.time))
    const remain=1-smooth(this.elapsed/this.time)
    return {x:mix(a.x,end.x,f),z:mix(a.z,end.z,f),drop:mix(a.drop,end.drop,f),
      bearing:to.bearing+this.bearing*remain,pitch:to.pitch+this.pitch*remain}
  }
}

export class Passenger{
  private view?:View
  private seat=-1
  private point?:Eye
  private journey?:Session['fixed']
  private car?:CameraCar
  private move?:Move
  private door?:Door
  private platform=new Vector3()
  private fov=0
  private cab?:{offset:Vector3;bearing:number;pitch:number;elapsed:number}
  private duty?:string|null
  clear(){
    this.view=this.move=this.cab=this.door=this.point=this.car=this.journey=this.duty=undefined
  }
  /** Hand the turn still to come to a player who looks around, so nothing pulls against them. */
  release(){
    const m=this.cab??this.move
    if(!m?.bearing&&!m?.pitch)return
    const left=1-smooth(m.elapsed/('time' in m?m.time:glide)),turn={bearing:m.bearing*left,pitch:m.pitch*left}
    m.bearing=m.pitch=0
    return turn
  }
  /** Settle into the driver's seat. The camera already has the driver's view. */
  drive(camera:PerspectiveCamera,g:Session,car:CameraCar,section:number,dt:number,reduced:boolean){
    if(this.journey!==g.fixed||this.view!=='walk'&&car!==this.car)this.clear()
    const group=car.sections[section].group,home=eyeAt.copy(camera.position)
    group.getWorldQuaternion(rotation)
    const local=()=>turned.setFromQuaternion(gaze.copy(rotation).invert().multiply(camera.quaternion),'YXZ')
    const {x:pitch,y:yaw}=local()
    if(reduced)this.cab=undefined
    else if(this.view&&this.view!=='cab'&&this.point){
      if(this.view==='walk'){
        camera.position.copy(this.platform)
        camera.rotation.set(this.point.pitch,-this.point.bearing,0,'YXZ')
      }else{
        // Come up the aisle, never across the seats beside the cab.
        const {minZ,maxZ}=g.interior,{bearing,pitch}=this.point
        project(camera,car,this.view==='aisle'?this.point:{...g.interior.aisle(section?maxZ:minZ,bearing,pitch),drop:0})
      }
      const offset=camera.position.clone().sub(home).applyQuaternion(gaze.copy(rotation).invert()),from=local()
      const room=this.view==='walk'?0:cabRoom[g.stock]
      if(room)offset.clampLength(0,room)
      else offset.set(0,sink,0)
      this.cab={offset,bearing:angle(-yaw,-from.y),pitch:from.x-pitch,elapsed:0}
    }
    this.view='cab'
    this.car=car
    this.journey=g.fixed
    this.move=this.door=undefined
    const move=this.cab
    if(move)move.elapsed+=dt
    if(move&&move.elapsed>=glide)this.cab=undefined
    const left=this.cab?1-smooth(this.cab.elapsed/glide):0
    camera.position.copy(home)
    camera.rotation.set(pitch+left*(move?.pitch??0),yaw-left*(move?.bearing??0),0,'YXZ')
    camera.quaternion.premultiply(rotation)
    this.point={...group.worldToLocal(up.copy(home)),drop:0,bearing:-yaw,pitch}
    this.point.z+=g.interior.centres[section]
    if(move)camera.position.addScaledVector(up.copy(move.offset).applyQuaternion(rotation),left)
  }
  update(camera:PerspectiveCamera,g:Session,car:CameraCar,dt:number,reduced:boolean,
    fov:number,yaw=0,pitch=0,touch=false){
    const view=g.walking?'walk':g.standing?'aisle':'saloon'
    // Session.start replaces the fixed clock, including on save restore.
    // The regular transfer reset only centres look and zoom.
    if(this.journey!==g.fixed||(this.view!=='walk'&&car!==this.car))this.clear()
    if(this.door&&view!=='walk'&&(g.train.doors<.78||Math.abs(g.train.speed)>.01))this.clear()
    if(this.door&&this.duty&&view==='walk'){
      const duty=g.traffic.find(t=>t.uid===this.duty)
      if(!duty||duty.doors<.78||Math.abs(duty.speed)>.01)this.clear()
    }
    const changed=this.view!==view||view==='saloon'&&this.seat!==g.seat
    let from=this.point
    if(changed||reduced){
      this.move=this.door=undefined
      if(!reduced&&from&&(view==='walk'||this.view==='walk')){
        const board=this.view==='walk'
        const portals=g.interior.portals(g.route,g.car)
        const door=portals.find(d=>board?g.rider&&Math.abs(g.rider.z-d.z)<d.width/2:
          Math.abs(d.project(camera.position).along)<d.width/2)
        if(door&&g.train.doors>=.78&&Math.abs(g.train.speed)<.01){
          this.door=door
          if(board)from=platformEye(g,car,door,this.platform,from.bearing,from.pitch)
          // The driver leaves through the cab wall, so start inside the door.
          else if(this.view==='cab')from={...from,x:door.side*.6,z:laneAt(door),drop:0}
        }else from=undefined
      }
    }
    let to:Eye
    if(view==='walk'){
      const p=g.walker
      if(!p)throw Error('Missing walker')
      to=this.door?platformEye(g,car,this.door,camera.position,p.bearing,p.pitch):{...p,drop:0}
    }else if(view==='aisle'){
      if(!g.rider)throw Error('Missing aisle rider')
      const {x,z}=g.ahead
      to={...g.rider,x:g.rider.x+x,z:g.rider.z+z,drop:0}
    }else to=seatEye(g,yaw,pitch,touch)
    if(changed&&from&&!reduced){
      const room=g.interior
      if(this.view==='cab'&&!this.door&&!cabRoom[g.stock])
        from={...from,...room.aisle(from.z,from.bearing,from.pitch),drop:0}
      const away=from.z-to.z
      if(!this.door&&Math.abs(away)>nearby)from={...from,x:g.interior.lane,z:to.z+clamp(away,-nearby,nearby),drop:0}
      this.move=new Move(from,to,z=>g.interior.aisle(z).x,this.fov-fov,this.door,this.view==='walk')
    }
    const p=this.move?.sample(to,dt)
    if(!p)this.move=this.door=undefined
    if(view!=='walk'||p)project(camera,car,p??to,this.door)
    this.view=view
    this.seat=g.seat
    if(view==='walk'){
      this.platform.copy(camera.position)
      this.point={x:camera.position.x,z:camera.position.z,drop:0,bearing:-camera.rotation.y,pitch:camera.rotation.x}
    }else{
      this.duty=g.controlled
      this.point=p??to
    }
    this.car=car
    this.journey=g.fixed
    this.fov=fov
    if(this.move)this.fov+=this.move.fovDelta*(1-smooth(this.move.elapsed/Math.min(this.move.time,.32)))
    return this.fov
  }
}
