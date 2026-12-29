import {Euler,MathUtils,Matrix4,Quaternion,Vector3,type Object3D,type PerspectiveCamera} from 'three'
import {initialLevel} from '../../render/levels.js'
import {Cab,type DeskAction,type Part} from './parts.js'
import {armsAt} from './light.js'
import {heldUpright} from './sight.js'
import {Limb,grasps,tipOf,type Grasp} from './reach.js'
import type {Coffee} from '../../core/coffee.js'
import type {Springs} from '../springs.js'

const {clamp,lerp}=MathUtils
/** What the hands do for the player. The vehicle moves the lever by itself. */
export type Deed=Exclude<DeskAction,'lever'|'power'|'brake'>
/** A switch that a hand goes to. `since` counts from the touch, and `from` is where a knob stood then. */
interface Errand {part:Part;top:Vector3;into:Vector3;since:number;from:number}
/** Seconds that a finger takes to push a key down, holds it there and lets it up. A knob takes a little longer to turn. */
const DOWN=.055,HELD=.12,UP=.07,TURNED=.17
/** A hand on a lever lies across it, a little raised at the knuckles. */
const ON_LEVER=new Quaternion().setFromEuler(new Euler(-Math.PI/2+.32,.12,0,'YXZ'))
/** The shoulders under and behind the eye, and how far to each side. */
const NECK=new Vector3(0,-.37,-.2),WIDE=.19
/** What a finger, two fingers with the thumb, and the palm touch with, from the middle of the hand. */
const touch={point:tipOf(grasps.point,0),pinch:tipOf(grasps.pinch,0).add(tipOf(grasps.pinch,4)).multiplyScalar(.5),palm:new Vector3(0,-.02,-.001)}
const at=new Vector3(),ahead=new Vector3(),up=new Vector3(),side=new Vector3(),axis=new Vector3(),shoulder=new Vector3(),seen=new Vector3(),turn=new Quaternion(),spin=new Quaternion(),basis=new Matrix4()
/** How far the hand bends towards the panel to press or to turn something, in radians. */
const DIP={point:.17,pinch:.3}
const mixed:number[]=[]
const between=(a:Grasp,b:Grasp,t:number)=>{
  for(let i=0;i<a.length;i++)mixed[i]=lerp(a[i],b[i],t)
  return mixed
}

/** The top of a switch and the way in which it is pushed. */
function topOf({rest:{position},travel,axis:out=[0,0,1]}:Part){
  const into=travel?new Vector3(...travel).normalize():new Vector3(...out).normalize().negate(),v=new Vector3(),top=new Vector3()
  let high=Infinity,count=0
  for(let i=0;i<position.length;i+=3)high=Math.min(high,v.fromArray(position,i).dot(into))
  for(let i=0;i<position.length;i+=3)if(v.fromArray(position,i).dot(into)<high+.0015){
    top.add(v)
    count++
  }
  return {top:top.divideScalar(count),into}
}

/** How a vehicle goes, the springs that shake what is loose in its cab, and the coffee of whoever drives the trip. Coffee steams while it is `cold` outside. */
export interface Trip {speed?:number;springs?:Springs;coffee?:Coffee;cold?:boolean}

/** Whoever sits in the cab that the player looks out of. There is never more than one. */
class Driver{
  cab?:Cab
  private readonly hands=[false,true].map(right=>({limb:new Limb(right),errands:[] as Errand[],shoulder:new Vector3()}))
  /** Whether the right hand has the lever, how firmly, and what the eye and the lever were at the last look. */
  private right=false
  private firm=0
  private value=NaN
  private speed=0
  private pulled=false
  private tall=false
  private camera?:PerspectiveCamera
  private springs?:Springs
  /** The switch that the player pointed at. */
  wanted?:Part

  sit(cab?:Cab,camera?:PerspectiveCamera,{springs,coffee,cold=false}:Trip={}){
    const tall=heldUpright(camera?.aspect??1)
    this.camera=camera
    if(cab!==this.cab||springs!==this.springs){
      if(this.cab){
        // The other end of the car has the same shape, so everything goes back to its place.
        this.springs?.car.loads.delete(this.cab.loose)
        this.cab.loose.rest()
        this.cab.sway()
      }
      this.springs=springs
      if(cab)springs?.shake(cab.loose,cab)
    }
    if(cab){
      cab.loose.poured=coffee
      cab.loose.cold=cold
    }
    if(cab===this.cab&&tall===this.tall)return
    for(const {errands} of this.hands)for(const {part} of errands.splice(0))this.leave(part)
    this.cab?.look(false,false)
    this.cab=cab
    this.tall=tall
    cab?.look(true,tall)
    this.value=NaN
    if(!cab)for(const {hand,elbow} of armsAt)hand.value.y=elbow.value.y=-9
    else this.right=(this.lever?.grip?.[0]??-1)>cab.seat[0]
  }
  private get lever(){return this.cab?.parts.find(part=>part.grip)}
  private leave(part:Part){
    this.cab?.push(part,0)
    const {due}=part
    part.due=undefined
    if(due!==undefined)this.cab?.set(part,part.level,due)
  }
  /** Whether the player can see a place in the cab. */
  private sees(place:Vector3){
    const {cab,camera}=this
    if(!cab||!camera)return false
    const {x,y,z}=cab.localToWorld(at.copy(place)).project(camera)
    return Math.max(Math.abs(x),Math.abs(y))<.97&&Math.abs(z)<1
  }
  /** Send a hand to a switch, to one in the picture if there is any. The free one goes, or the one on the lever if that is much nearer and nothing moves. */
  press(action:Deed){
    const {cab,wanted}=this
    this.wanted=undefined
    if(!cab)return
    let best:{hand:number;errand:Errand}|undefined,least=Infinity
    for(const part of wanted?.action===action?[wanted]:cab.parts)if(part.action===action)for(const [i,{shoulder,errands}] of this.hands.entries()){
      // Another hand keeps a wheel, and the lever of a train that brakes in an emergency needs none.
      const holds=(i===1)===this.right&&action!=='emergency'&&cab.rest?.on!=='wheel'
      if(holds&&this.speed>.1)continue
      const {top,into}=topOf(part),far=top.distanceTo(shoulder)+(holds?.3:0)+(this.sees(top)?0:.7)+errands.length*.2
      if(far>=least)continue
      least=far
      best={hand:i,errand:{part,top,into,since:-1,from:0}}
    }
    if(!best)return
    const {errands}=this.hands[best.hand],{part}=best.errand
    // Whoever is in a hurry does not press the same key more than twice in a row.
    if(errands.filter(errand=>errand.part===part).length>1)return
    if(part.pivot)part.due??=part.value
    errands.push(best.errand)
    if(errands.length===1)this.send(best.hand)
  }
  /** The emergency brake stays down for as long as the player holds it. */
  pull(on:boolean){
    if(on&&!this.pulled)this.press('emergency')
    this.pulled=on
  }
  private send(i:number){
    const {limb,errands:[errand]}=this.hands[i]
    if(errand)this.aim(i,errand)
    else this.home(i)
    const far=at.fromArray(limb.goal).distanceTo(side.fromArray(limb.now))
    limb.go(far<.02?.09:errand?clamp(.23+far*.3,.25,.45):clamp(.3+far*.25,.32,.5),Math.min(.05,far*.16),!!errand)
  }
  /** Set the goal of a hand on a switch. */
  private aim(i:number,{part,top,into,since,from}:Errand){
    const {limb,shoulder}=this.hands[i],s=limb.right?-1:1,way=part.action==='emergency'?'palm':part.pivot?'pinch':'point'
    const down=part.pivot?0:part.pushed*at.fromArray(part.travel??[0,0,0]).length()
    ahead.copy(top).sub(shoulder).setY(0).normalize()
    if(way==='palm')up.copy(into).negate()
    else{
      // The hand lies along the panel, so that the driver sees over it what the finger does.
      const rise=Math.min(.45,Math.atan2(-into.z,-into.y)-DIP[way])
      up.set(0,Math.cos(rise),0).addScaledVector(ahead,-Math.sin(rise))
    }
    ahead.addScaledVector(up,-ahead.dot(up)).normalize()
    if(part.pivot&&since>=0)up.applyAxisAngle(ahead,-(part.value-from)*(part.swing??0)*.7)
    turn.setFromRotationMatrix(basis.makeBasis(side.crossVectors(ahead,up),ahead,up))
    at.copy(touch[way])
    at.x*=s
    at.applyQuaternion(turn).negate().add(top).addScaledVector(into,down+(way==='point'?-.0074:way==='pinch'?.004:0))
    limb.aim(at,turn,grasps[way])
  }
  /** Set the goal of a hand that has nothing to press. */
  private home(i:number){
    const {limb}=this.hands[i],{cab,lever,firm}=this,holds=limb.right===this.right,rest=cab?.rest
    const angle=(lever?.value??0)*(lever?.swing??0)
    axis.fromArray(lever?.axis??[1,0,0]).normalize()
    if(holds&&lever?.grip){
      const wheel=rest?.on==='wheel'
      turn.copy(ON_LEVER)
      if(limb.right){
        turn.y*=-1
        turn.z*=-1
      }
      if(!wheel)turn.premultiply(spin.setFromAxisAngle(axis,angle*.7))
      at.fromArray(lever.grip).sub(up.fromArray(lever.pivot??[0,0,0])).applyAxisAngle(axis,angle).add(up)
      at.y+=.004
      limb.aim(at,turn,wheel?between(grasps.ease,grasps.rim,firm):between(grasps.loose,grasps.grip,firm))
    }else if(rest){
      at.fromArray(rest.at)
      turn.fromArray(rest.turn)
      if(rest.on==='wheel'){
        // The rim runs through this hand, which goes along for only a part of the way and stays clear of the other arm.
        at.sub(up.fromArray(lever?.pivot??[0,0,0])).applyAxisAngle(axis,angle*.35).add(up)
        turn.premultiply(spin.setFromAxisAngle(axis,angle*.2))
      }
      if(rest.on!=='desk')at.addScaledVector(side.set(0,0,1).applyQuaternion(turn),-.0095)
      limb.aim(at,turn,rest.on==='desk'?grasps.rest:between(grasps.ease,grasps.rim,rest.on==='wheel'?firm:.25))
    }else{
      // Nothing to rest on: the hand lies in the lap.
      at.set(shoulder.x+(limb.right?-.06:.06),shoulder.y-.48,shoulder.z-.05)
      limb.aim(at,turn.copy(ON_LEVER),grasps.rest)
    }
  }
  /** Where a hand is on its errand, `dt` later. */
  private work(i:number,dt:number){
    const {cab}=this,{limb,errands}=this.hands[i],[errand]=errands
    if(!cab||!errand)return
    const {part}=errand
    if(errand.since<0){
      if(!limb.arrived)return
      errand.since=0
      errand.from=part.value
    }else errand.since+=dt
    const down=part.pivot?TURNED:DOWN,until=down+(part.pivot?.03:HELD)
    if(part.action==='emergency'&&this.pulled)errand.since=Math.min(errand.since,until)
    const {since,from}=errand
    cab.push(part,since<until?Math.min(1,since/down):part.pivot?1:Math.max(0,1-(since-until)/UP),from)
    if(since<until+(part.pivot?0:UP))return
    this.leave(part)
    errands.shift()
    this.send(i)
  }
  live(eye:Vector3,dt:number,speed:number){
    const {cab,lever}=this
    if(!cab)return
    this.speed=Math.abs(speed)
    cab.sway()
    const [x,y,z]=cab.seat,fresh=Number.isNaN(this.value),value=lever?.value??0
    cab.worldToLocal(seen.copy(eye))
    // The shoulders sway with the head on the springs of the car. They lean with it to the glass, but not all the way.
    shoulder.set(x+clamp(seen.x-x,-.08,.08),y+clamp(seen.y-y,-.06,.06),z+clamp((seen.z-z)*.6,-.3,.06)).add(NECK)
    // A picture that looks down to the knees would show them. Whoever sits upright has them farther back.
    if(this.tall)shoulder.z+=.12
    const goal=value<-.02?.8-.2*value:value>.02?.6:0,firm=fresh?goal:this.firm+(goal-this.firm)*-Math.expm1(-dt*7)
    let moved=fresh||value!==this.value||Math.abs(firm-this.firm)>1e-4
    this.firm=firm
    this.value=value
    for(const [i,hand] of this.hands.entries()){
      const {limb,errands}=hand,to=side.copy(shoulder)
      to.x+=i?WIDE:-WIDE
      if(to.distanceToSquared(hand.shoulder)>4e-8)moved=true
      hand.shoulder.copy(to)
      limb.shoulder.copy(to)
      if(limb.right)limb.shoulder.x*=-1
      this.work(i,dt)
      if(errands[0])this.aim(i,errands[0])
      else this.home(i)
      if(fresh)limb.jump()
      if(errands[0]||!limb.arrived)moved=true
      limb.step(dt)
    }
    // Nothing is worked out or sent while nothing moves.
    if(moved)for(const [i,{limb}] of this.hands.entries()){
      limb.pose()
      const {hand,elbow}=armsAt[i]
      hand.value.set(limb.now[0]*(limb.right?-1:1),limb.now[1]+.02,limb.now[2])
      elbow.value.copy(limb.elbow)
    }
  }
}
export const driver=new Driver()

let entered:Object3D|null=null,rooms:Cab[]=[]
/** Say which vehicle has the camera inside. From outside, a phone draws no cab and never loads one. */
export function enter(vehicle:Object3D|null){
  if(!initialLevel.compact||vehicle===entered)return
  for(const cab of rooms)cab.visible=false
  entered=vehicle
  rooms=[]
  vehicle?.traverse(o=>{if(o instanceof Cab)rooms.push(o)})
  for(const cab of rooms)cab.visible=true
}

const local=new Vector3()
let car:Object3D|null=null,cabs:Cab[]=[],blades:Object3D[]=[]
/** The cab that somebody drives, and all that keeps light from its desk. */
export const seated=()=>driver.cab&&{cab:driver.cab,shapes:[driver.cab,...blades]}
/** Say which vehicle has the camera in one of its cabs, how long the last picture was ago and how the trip goes. */
export function lookThrough(next:Object3D|null,camera?:PerspectiveCamera,dt=0,trip:Trip={}){
  if(next!==car){
    car=next
    cabs=[]
    blades=[]
    car?.traverse(o=>{
      if(o instanceof Cab)cabs.push(o)
      else if(o.name==='Wipers')blades.push(o)
    })
  }
  if(!car||!camera)return driver.sit()
  const eye=camera.position
  // A vehicle has a cab at each end. The eye is in the one where it is behind the desk.
  const far=(cab:Cab)=>cab.worldToLocal(local.copy(eye)).distanceToSquared(side.fromArray(cab.seat))
  for(const cab of cabs)cab.updateWorldMatrix(true,false)
  driver.sit(cabs.length?cabs.reduce((a,b)=>far(b)<far(a)?b:a):undefined,camera,trip)
  driver.live(eye,dt,trip.speed??0)
}
