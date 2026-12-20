import {lane} from '../lahijuna/interior.js'
import {interiorPose as shortPose} from '../x34/interior.js'
import {interiorPose as restaurantPose} from '../sparakoff/interior.js'
import {Vector3, Quaternion, type PerspectiveCamera} from 'three'
import {angle, mix, smooth} from '../core/route.js'
import type {Session} from '../core/session.js'
import type {Rider} from '../interior/index.js'
import {occupied,type Door as Opening} from '../interior/layout.js'
import {interiorPose} from '../valmet/interior.js'
import {aisleCamera} from './fleet.js'
import type {CameraCar} from './lens.js'

// x and z are continuous saloon coordinates. Drop is measured down from
// the local standing eye, including the moving floor of the Valmet stairs.
interface Point {x:number; z:number; drop:number}
interface Eye extends Rider, Point {}
type View='walk'|'aisle'|'saloon'
interface Stop extends Point {time:number}
interface Door extends Opening {yaw:number; entryOffset?:number}

const up=new Vector3(),rotation=new Quaternion()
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

function seatEye(g:Session,yaw:number,pitch:number,touch:boolean):Eye{
  const s=g.interior.seats[g.seat],side=Math.sign(s.x)
  if(g.stock==='sparakoff'||g.stock==='x34'){
    const pose=g.stock==='x34'?shortPose:restaurantPose
    const p=pose(null,g.seat)!
    const standing=pose({x:p.x,z:p.z,bearing:0,pitch:0})!
    return {x:p.x,z:p.z,drop:standing.y-p.y,bearing:-p.yaw-yaw,pitch:p.pitch+pitch}
  }
  const valmet=g.stock==='valmet'
  const native=valmet?interiorPose(null,g.seat):null
  const forward=s.facing===1?0:Math.PI
  // The sideways folding seats already face the opposite door.
  if(native&&'fold' in s&&s.fold)return {x:native.x,z:native.z,drop:.41,
    bearing:-native.yaw-yaw,pitch:native.pitch+pitch}
  if(g.stock==='sm5'){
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
  }else if(first){
    // If both preferred windows are occupied, the first free seat can
    // be on the aisle. Lean forward enough to see past a neighbour.
    const neighbour=g.seat+side
    if(occupied(g.number,neighbour))z=s.z-.21*s.facing
    turn=1.41
  }
  return {x:s.x,z,drop:valmet?.41:.42,bearing:-forward+side*s.facing*turn-yaw,
    pitch:(native?.pitch??-.055)+pitch}
}

function platformEye(g:Session,car:CameraCar,d:Door,world:Vector3,bearing:number,pitch:number):Eye{
  const p=car.sections[d.section].group.worldToLocal(world.clone())
  const rider={x:p.x,z:p.z+g.interior.centres[d.section],bearing:bearing+d.yaw,pitch}
  const sill={...rider,z:laneAt(d)}
  const height=g.stock==='sm5'?2.19:g.stock==='x34'?shortPose(sill)?.y:
    g.stock==='sparakoff'?restaurantPose(rider)?.y:
    g.stock==='valmet'?interiorPose(sill)?.y:1.98
  return {...rider,drop:(height??p.y)-p.y}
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
  constructor(from:Eye,to:Eye,centre:number,readonly fovDelta:number,door?:Door,board=false){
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
    const aisle=(p:Point)=>({x:centre,z:p.z,drop:0})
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
  private duty?:string|null
  clear(){
    this.view=this.move=this.door=this.point=this.car=this.journey=this.duty=undefined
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
    if(g.stock==='sm5'&&this.view!==view&&(this.view==='walk'||view==='walk'))this.clear()
    const changed=this.view!==view||view==='saloon'&&this.seat!==g.seat
    let from=this.point
    if(changed||reduced){
      this.move=this.door=undefined
      if(!reduced&&from&&(view==='walk'||this.view==='walk')){
        const board=this.view==='walk'
        const portals=g.interior.portals(g.route,g.train)
        const door=portals.find(d=>board?g.rider&&Math.abs(g.rider.z-d.z)<d.width/2:
          Math.abs(d.project(camera.position).along)<d.width/2)
        if(door&&g.train.doors>=.78&&Math.abs(g.train.speed)<.01){
          this.door=door
          if(board)from=platformEye(g,car,door,this.platform,from.bearing,from.pitch)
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
      to={...g.rider,drop:0}
    }else to=seatEye(g,yaw,pitch,touch)
    if(changed&&from&&!reduced){
      this.move=new Move(from,to,g.stock==='valmet'?.19:g.stock==='sm5'?lane:0,this.fov-fov,this.door,this.view==='walk')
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
