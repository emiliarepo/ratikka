import {runSpeed,walkSpeed,type WalkInput} from '../../core/stride.js'
import {clamp} from '../../core/route.js'
import type {MetroWalker} from '../journey.js'
import {harbourMouth,harbourWall} from '../west/junction.js'
import {resolveHallCollision} from './hall.js'
import type {passage} from './layout.js'

export type Layout=ReturnType<typeof passage>

// Only verified entrances; a newly mapped connection must not inherit this
// behavior from its station without its own placement and collision checks.
const connected:Record<string,readonly string[]>={
  '1000104':['A','B'],
  '1000106':['A','B','C','D','E'],
}
function sharedHall(route:Layout){
  const {station,entrance,hall,label}=route
  if(!hall||station.id!==hall.stationId||hall.activeExit!==label)return false
  if(!connected[station.id]?.includes(label))return false
  return station.entrances.some(e=>e.id===entrance&&e.label===label)
}

// Coordinates run from the street towards the platform. Keep the look
// direction relative to the passage as it bends, including when backing up.
export class PassageWalk {
  s:number
  offset=0
  reached?:'street'|'platform'
  private tilt=0
  private speed=0
  private sideLeg=false
  private finalStreet?:string
  private readonly startOffset:number

  constructor(readonly route:Layout,readonly entrance:string,readonly inbound:boolean,p:MetroWalker){
    this.s=inbound?0:route.length
    this.sideLeg=!!(inbound&&route.harbour&&entrance===route.harbour.b)
    const a=this.sideLeg?route.harbour!.side(0):route.sample(this.s)
    this.offset=clamp((p.x-a.x)*Math.cos(a.bearing)+(p.z-a.z)*Math.sin(a.bearing),-.95,.95)
    this.startOffset=Math.abs(this.offset)
    p.bearing=a.bearing+(inbound?0:Math.PI)
  }
  get remaining(){
    const hub=this.route.harbour
    if(hub&&this.sideLeg)return this.inbound?hub.sideLength-this.s+this.route.length-hub.gateS+hub.gateZ:this.s
    return this.inbound?this.route.length-this.s:this.s
  }
  get exitEntrance(){
    const hub=this.route.harbour
    return this.finalStreet??(hub?(this.sideLeg?hub.b:hub.a):this.entrance)
  }
  get inSideCorridor(){return this.sideLeg}
  get exitLabel(){return this.route.harbour?.street(this.exitEntrance).label??this.route.label}
  skipToStreet(){
    this.finalStreet=this.sideLeg?this.route.harbour?.b:this.entrance
    this.reached='street'
  }
  // These public halls have one identical, level approach frame
  // across every modeled route. Other stations need their own alignment
  // check, even if the labels or eventual landing happen to match.
  get atExitChoice(){
    const {hall,entrance}=this.route
    return !this.reached&&entrance===this.entrance&&!!hall&&
      this.s>hall.start+1&&this.s<hall.end-1&&sharedHall(this.route)
  }
  branch(route:Layout,entrance:string):PassageWalk|undefined{
    const current=this.route,from=current.hall,to=route.hall
    if(!this.atExitChoice||!from||!to||this.entrance===entrance||entrance!==route.entrance||
      current.station.id!==route.station.id||!sharedHall(route)||
      !current.station.entrances.some(e=>e.id===entrance&&e.label===route.label))return
    const s=to.start+(this.s-from.start),epsilon=.0001
    if(!(s>to.start+1&&s<to.end-1))return
    // Compare both the actual offset and the two local tangents. A and B
    // can represent identical bearings one full turn apart.
    for(const delta of [-1,0,1]){
      const a=current.sample(this.s+delta,this.offset),b=route.sample(s+delta,this.offset)
      if(a.carry||b.carry||a.slope||b.slope||Math.abs(this.offset)>Math.min(a.half,b.half)||
         !(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<epsilon)||
         !(Math.cos(a.bearing-b.bearing)>1-1e-10))return
    }
    const resolved=resolveHallCollision(to,s,this.offset)
    if(!(Math.hypot(s-resolved.s,this.offset-resolved.offset)<epsilon))return
    // Never reset the live person or camera. A fresh identity makes an
    // old asynchronous street preparation harmless. E now skips to the
    // selected street, but walking continues with exactly the same motion.
    const next=new PassageWalk(route,entrance,false,{...route.sample(route.length),pitch:0})
    next.s=s;next.offset=this.offset
    next.speed=this.speed;next.tilt=this.tilt
    return next
  }
  step(p:MetroWalker,input:WalkInput,dt:number){
    if(this.reached)return
    if(this.sideLeg){this.stepSide(p,input,dt);return}
    const hub=this.route.harbour
    const a=this.route.sample(this.s,this.offset)
    p.bearing+=(input.turn??0)*dt
    const angle=p.bearing-a.bearing,forward=input.forward??0,right=input.right??0
    const pace=(input.run?runSpeed:walkSpeed)/Math.max(1,Math.hypot(forward,right))
    const target=pace*(forward*Math.cos(angle)-right*Math.sin(angle))
    this.speed+=(target-this.speed)*-Math.expm1(-24*dt)
    const lane=this.offset<0?-1:1
    const push=a.carry*lane
    const distance=(this.speed/Math.hypot(1,a.slope)+push)*dt
    let s=clamp(this.s+distance,0,this.route.length)
    const b=this.route.sample(s)
    let offset=this.offset+pace*(forward*Math.sin(angle)+right*Math.cos(angle))*dt
    if(a.carry||b.carry){
      // The centre divider ends on the flat landing. Approach the right
      // lane gradually before reaching it, then stay on the chosen side.
      offset=lane*Math.max(.29,lane*offset)
    }else{
      for(const flight of this.route.flights){
        const edge=this.speed>0?flight.s-s:s-flight.s-flight.run
        if(edge<0||edge>1.8||Math.abs(this.speed)<.01)continue
        const preferred=Math.abs(offset)>.25?Math.sign(offset):Math.sign(this.speed)
        offset=preferred*Math.max(preferred*offset,.38*(1-edge/1.8))
      }
    }
    if(hub&&this.offset<=hub.gateZ&&offset>=hub.gateZ&&offset>this.offset){
      const frac=(hub.gateZ-this.offset)/(offset-this.offset)
      const cross=this.s+(s-this.s)*frac
      // The collision opening is narrower than its visible door jamb by
      // body radius. A near miss slides along the wall, not into the leg.
      if(Math.abs(cross-hub.gateS)<=harbourMouth.half-harbourMouth.clearance){
        this.sideLeg=true
        this.s=Math.max(0,hub.sideLength-(offset-hub.gateZ))
        this.offset=cross-hub.gateS
        this.speed=-(offset-hub.project(p.x,p.z).offset)/dt
        const q=hub.side(this.s,this.offset)
        p.x=q.x;p.y=q.y;p.z=q.z
        return
      }
    }
    const halfAt=(u:number)=>{
      const fromStart=this.inbound?u:this.route.length-u
      return Math.min(this.route.sample(u).half,.08+(this.route.length-fromStart)*.65,this.startOffset+.08+fromStart*.65)
    }
    const hall=this.route.hall
    const wall=(u:number)=>{
      if(!hub||!hall||u<hall.start||u>hall.end)return Infinity
      if(Math.abs(u-hub.gateS)<=harbourMouth.half-harbourMouth.clearance)return hub.gateZ
      return harbourWall(hall.start,u,hall.halfWidth)-harbourMouth.clearance
    }
    const cap=(u:number,h:number)=>Math.min(h,wall(u))
    // A perpendicular jamb or corner stops travel *along* the wall rather
    // than stepping a player one body-width sideways as the room narrows.
    if(hub){
      const tray=Math.min(offset,this.offset)
      if(tray>wall(s)&&tray<=wall(this.s)+1e-8){
        let near=this.s,far=s
        for(let i=0;i<14;i++){
          const mid=(near+far)/2
          if(tray<=wall(mid))near=mid
          else far=mid
        }
        s=near
      }
    }
    const half=halfAt(s)
    const resolved=resolveHallCollision(hall,s,clamp(offset,-half,cap(s,half)))
    const nextS=clamp(resolved.s,0,this.route.length)
    const nextHalf=halfAt(nextS)
    this.offset=clamp(resolved.offset,-nextHalf,cap(nextS,nextHalf))
    const q=this.route.sample(nextS,this.offset)
    p.bearing+=q.bearing-a.bearing
    const tilt=.62*Math.atan(q.slope)*Math.cos(angle)
    const adjust=(tilt-this.tilt)*-Math.expm1(-4*dt)
    p.pitch=clamp(p.pitch+adjust,-1.34,1.34)
    this.tilt+=adjust
    this.s=nextS
    p.x=q.x;p.y=q.y;p.z=q.z
    if(nextS===0&&distance<0){this.finalStreet=hub?.a;this.reached='street'}
    if(nextS===this.route.length&&distance>0)this.reached='platform'
  }
  private stepSide(p:MetroWalker,input:WalkInput,dt:number){
    const hub=this.route.harbour!,L=hub.sideLength
    const prev=hub.side(this.s,this.offset)
    p.bearing+=(input.turn??0)*dt
    const angle=p.bearing-prev.bearing,forward=input.forward??0,right=input.right??0
    const pace=(input.run?runSpeed:walkSpeed)/Math.max(1,Math.hypot(forward,right))
    const speed=pace*(forward*Math.cos(angle)-right*Math.sin(angle))
    this.speed+=(speed-this.speed)*-Math.expm1(-24*dt)
    const s=this.s+this.speed*dt,side=pace*(forward*Math.sin(angle)+right*Math.cos(angle))*dt
    const half=Math.min(harbourMouth.half-harbourMouth.clearance,.08+1.15*Math.max(0,s))
    const offset=clamp(this.offset+side,-half,half)
    if(s>=L){
      // Change coordinate systems exactly at the physical doorway. Keep
      // player bearing and pitch; project the remainder into the hall.
      this.sideLeg=false
      this.s=hub.gateS+offset
      this.offset=hub.gateZ-(s-L)
      this.speed=side/dt
      const q=this.route.sample(this.s,this.offset)
      p.x=q.x;p.y=q.y;p.z=q.z
      return
    }
    this.s=Math.max(0,s)
    this.offset=offset
    const q=hub.side(this.s,this.offset)
    p.bearing+=Math.atan2(Math.sin(q.bearing-prev.bearing),Math.cos(q.bearing-prev.bearing))
    p.x=q.x;p.y=q.y;p.z=q.z
    if(s<=0&&this.speed<0){this.finalStreet=hub.b;this.reached='street'}
  }
}
