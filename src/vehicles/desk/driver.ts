import {Euler,MathUtils,Matrix4,Quaternion,Vector3,type Object3D,type PerspectiveCamera} from 'three'
import {initialLevel} from '../../render/levels.js'
import {Cab,type DeskAction,type Part} from './parts.js'
import {armsAt} from './light.js'
import {heldUpright} from './sight.js'
import {Limb,around,grasps,tipOf,type Grasp} from './reach.js'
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
/** A hand that has closed around a handle: level, with the knuckles over it. */
const ON_HANDLE=new Quaternion().setFromEuler(new Euler(-Math.PI/2+.1,.12,0,'YXZ'))
/** The hand of a lever as it holds on, and as it rests there with fingers that hardly press. */
const holds=new Map<number,{firm:ReturnType<typeof around>;light:Grasp}>()
const holdOf=(girth:number)=>{
  const known=holds.get(girth)??{firm:around(girth),light:around(girth+.0035).hold}
  holds.set(girth,known)
  return known
}
/** The shoulders under and behind the eye, and how far to each side. */
const NECK=new Vector3(0,-.37,-.2),WIDE=.19
/** What a finger, two fingers with the thumb, and the palm touch with, from the middle of the hand. */
const touch={point:tipOf(grasps.point,0),pinch:tipOf(grasps.pinch,0).add(tipOf(grasps.pinch,4)).multiplyScalar(.5),palm:new Vector3(0,-.02,-.001)}
const at=new Vector3(),ahead=new Vector3(),up=new Vector3(),side=new Vector3(),axis=new Vector3(),shoulder=new Vector3(),corner=new Vector3(),below=new Vector3(),seen=new Vector3(),turn=new Quaternion(),spin=new Quaternion(),basis=new Matrix4()
/** How far the hand bends towards the panel to press or to turn something, in radians. */
const DIP={point:.17,pinch:.3}
const mixed:number[]=[]
const between=(a:Grasp,b:Grasp,t:number)=>{
  for(let i=0;i<a.length;i++)mixed[i]=lerp(a[i],b[i],t)
  return mixed
}
/** The same grasp with the first finger up. */
const lifted=(hold:number[],up:number)=>{
  hold[0]-=up
  return hold
}

/** What a hand does that has nothing to do: how far it lies aside and towards the body in metres, how far the fingers close from 0 to 1, and how
 * far the first of them is up in radians. */
interface Ease {aside:number;back:number;close:number;up:number}
const ease=(close=0,up=0,aside=0,back=0):Ease=>({aside,back,close,up}),still=ease()
/** While the vehicle stands, the hand on the lever or the free one moves after so many seconds, and takes so long. */
const fidgets:readonly {wait:number;free?:boolean;to:Ease;time:number}[]=[
  {wait:6,to:ease(.6),time:.5},
  {wait:3.4,to:ease(.6,.42),time:.1},{wait:.12,to:ease(.6),time:.08},{wait:.14,to:ease(.6,.42),time:.1},{wait:.12,to:ease(.6),time:.08},
  {wait:5,free:true,to:ease(.45,0,.026,.012),time:.55},
  {wait:7,to:ease(.1),time:.6},
  {wait:4,free:true,to:ease(.2,.3,.026,.012),time:.12},{wait:.15,free:true,to:ease(.2,0,.026,.012),time:.1},
  {wait:6,free:true,to:still,time:.5}
]
/** Seconds after a stop until the driver turns to the next page, and how old the coffee of a trip is that has only begun. */
const PAGE=2.2,NEW=3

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
  private readonly hands=[false,true].map(right=>({limb:new Limb(right),errands:[] as Errand[],shoulder:new Vector3(),ease:still}))
  /** Whether the right hand has the lever, how firmly, and what the eye and the lever were at the last look. */
  private right=false
  private firm=0
  private value=NaN
  private speed=0
  private pulled=false
  private tall=false
  private camera?:PerspectiveCamera
  private springs?:Springs
  /** Seconds since the hands last had something to do, and what they do next to pass the time. */
  private idle=0
  private next=0
  /** Whether another trip has begun since the running sheet was turned, and whether the free hand has its page. */
  private due=false
  private page?:'reached'|'taken'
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
      if(coffee&&coffee!==cab.loose.poured&&coffee.age<NEW)this.due=cab.loose.pages.length>1
      cab.loose.poured=coffee
      cab.loose.cold=cold
    }
    if(cab===this.cab&&tall===this.tall)return
    for(const {errands} of this.hands)for(const {part} of errands.splice(0))this.leave(part)
    this.cab?.look(false,false)
    this.page=undefined
    this.idle=0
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
    if(part.pivot)this.hold(i,'pinch',top,into,0,since<0?0:(part.value-from)*(part.swing??0)*.7)
    else this.hold(i,part.action==='emergency'?'palm':'point',top,into,part.pushed*at.fromArray(part.travel??[0,0,0]).length())
  }
  /** Hold a hand to a place that it touches along `into`, so far down and rolled over by so much. */
  private hold(i:number,way:keyof typeof touch,top:Vector3,into:Vector3,down=0,roll=0){
    const {limb,shoulder}=this.hands[i],s=limb.right?-1:1
    ahead.copy(top).sub(shoulder).setY(0).normalize()
    if(way==='palm')up.copy(into).negate()
    else{
      // The hand lies along the panel, so that the driver sees over it what the finger does.
      const rise=Math.min(.45,Math.atan2(-into.z,-into.y)-DIP[way])
      up.set(0,Math.cos(rise),0).addScaledVector(ahead,-Math.sin(rise))
    }
    ahead.addScaledVector(up,-ahead.dot(up)).normalize()
    if(roll)up.applyAxisAngle(ahead,-roll)
    turn.setFromRotationMatrix(basis.makeBasis(side.crossVectors(ahead,up),ahead,up))
    at.copy(touch[way])
    at.x*=s
    at.applyQuaternion(turn).negate().add(top).addScaledVector(into,down+(way==='point'?-.0074:way==='pinch'?.004:0))
    limb.aim(at,turn,grasps[way])
  }
  /** Set the goal of a hand that has nothing to press. */
  private home(i:number){
    const {limb,ease:{aside,back,close,up:finger}}=this.hands[i],{cab,lever,firm}=this,holds=limb.right===this.right,rest=cab?.rest
    const angle=(lever?.value??0)*(lever?.swing??0)
    axis.fromArray(lever?.axis??[1,0,0]).normalize()
    if(holds&&lever?.grip){
      const wheel=rest?.on==='wheel',own=lever.girth?holdOf(lever.girth):undefined
      turn.copy(own?ON_HANDLE:ON_LEVER)
      if(limb.right){
        turn.y*=-1
        turn.z*=-1
      }
      if(!wheel)turn.premultiply(spin.setFromAxisAngle(axis,angle*.7))
      at.fromArray(lever.grip).sub(up.fromArray(lever.pivot??[0,0,0])).applyAxisAngle(axis,angle).add(up)
      if(own)at.sub(side.copy(own.firm.middle).applyQuaternion(turn))
      else at.y+=.004
      limb.aim(at,turn,lifted(own?between(own.light,own.firm.hold,Math.max(firm,close)):between(grasps.ease,grasps.rim,Math.max(firm,close)),finger))
    }else if(rest){
      at.fromArray(rest.at)
      turn.fromArray(rest.turn)
      if(rest.on==='wheel'){
        // The rim runs through this hand, which goes along for only a part of the way and stays clear of the other arm.
        at.sub(up.fromArray(lever?.pivot??[0,0,0])).applyAxisAngle(axis,angle*.35).add(up)
        turn.premultiply(spin.setFromAxisAngle(axis,angle*.2))
      }
      if(rest.on==='desk')at.add(side.set(limb.right?aside:-aside,-back,0).applyQuaternion(turn))
      else at.addScaledVector(side.set(0,0,1).applyQuaternion(turn),-.0095)
      limb.aim(at,turn,lifted(rest.on==='desk'?between(grasps.rest,grasps.ease,close):between(grasps.ease,grasps.rim,Math.max(rest.on==='wheel'?firm:.25,close)),finger))
    }else{
      // Nothing to rest on: the hand lies in the lap.
      at.set(shoulder.x+(limb.right?aside-.06:.06-aside),shoulder.y-.48,shoulder.z-.05+back)
      limb.aim(at,turn.copy(ON_LEVER),lifted(between(grasps.rest,grasps.ease,close),finger))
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
  /** Set the goal of a hand that holds the first page of the running sheet near its lower corner. */
  private pinch(i:number){
    this.cab?.loose.pages[0]?.edge(this.hands[i].limb.right,corner,below)
    this.hold(i,'pinch',corner,below)
  }
  /** Pull the first page out and push it back in below the others. It goes on by itself when something calls the hand away. */
  private leaf(i:number){
    const {cab}=this
    if(!cab)return
    if(this.page==='reached'&&this.hands[i].limb.arrived){
      cab.loose.leaf()
      this.page='taken'
    }else if(this.page==='taken'&&!cab.loose.leafing){
      this.page=undefined
      return this.send(i)
    }
    this.pinch(i)
  }
  /** Something to do for hands that have nothing to do. */
  private fidget(dt:number){
    const {hands}=this,free=Number(!this.right)
    if(this.page||hands.some(({errands})=>errands.length))this.idle=0
    else if(this.speed>.1){
      this.idle=0
      for(const [i,hand] of hands.entries())if(hand.ease!==still){
        hand.ease=still
        this.send(i)
      }
    }else this.idle+=dt
    if(this.due&&this.idle>PAGE&&this.springs&&!this.tall){
      this.due=false
      this.page='reached'
      this.pinch(free)
      return hands[free].limb.go(.5,.03,true)
    }
    const {wait,free:other=false,to,time}=fidgets[this.next]
    if(this.idle<wait)return
    this.idle=0
    this.next=(this.next+1)%fidgets.length
    const i=other?free:1-free
    hands[i].ease=to
    this.home(i)
    hands[i].limb.go(time,time>.3?.012:0,true)
  }
  live(eye:Vector3,dt:number,speed:number){
    const {cab,lever}=this
    if(!cab)return
    this.speed=Math.abs(speed)
    cab.sway()
    cab.material.daylight?.bring()
    const [x,y,z]=cab.seat,fresh=Number.isNaN(this.value),value=lever?.value??0
    cab.worldToLocal(seen.copy(eye))
    // The shoulders sway with the head on the springs of the car. They lean with it to the glass, but not all the way.
    shoulder.set(x+clamp(seen.x-x,-.08,.08),y+clamp(seen.y-y,-.06,.06),z+clamp((seen.z-z)*.6,-.3,.06)).add(NECK)
    // A picture that looks down to the knees would show them. Whoever sits upright has them farther back.
    if(this.tall)shoulder.z+=.12
    const goal=value<-.02?.8-.2*value:value>.02?.6:0,firm=fresh?goal:this.firm+(goal-this.firm)*-Math.expm1(-dt*7)
    this.fidget(dt)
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
      const leafs=this.page&&(i===1)!==this.right
      if(errands[0])this.aim(i,errands[0])
      else if(leafs)this.leaf(i)
      else this.home(i)
      if(fresh)limb.jump()
      if(errands[0]||leafs||!limb.arrived)moved=true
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
      else if(o.name==='Wipers'||o.name==='Wiper')blades.push(o)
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
