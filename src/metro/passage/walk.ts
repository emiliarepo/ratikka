import {runSpeed,walkSpeed,type WalkInput} from '../../core/stride.js'
import {clamp} from '../../core/route.js'
import type {MetroWalker} from '../journey.js'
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
  private readonly startOffset:number

  constructor(readonly route:Layout,readonly entrance:string,readonly inbound:boolean,p:MetroWalker){
    this.s=inbound?0:route.length
    const a=route.sample(this.s)
    this.offset=clamp((p.x-a.x)*Math.cos(a.bearing)+(p.z-a.z)*Math.sin(a.bearing),-.95,.95)
    this.startOffset=Math.abs(this.offset)
    p.bearing=a.bearing+(inbound?0:Math.PI)
  }
  get remaining(){return this.inbound?this.route.length-this.s:this.s}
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
    const a=this.route.sample(this.s,this.offset)
    p.bearing+=(input.turn??0)*dt
    const angle=p.bearing-a.bearing,forward=input.forward??0,right=input.right??0
    const pace=(input.run?runSpeed:walkSpeed)/Math.max(1,Math.hypot(forward,right))
    const target=pace*(forward*Math.cos(angle)-right*Math.sin(angle))
    this.speed+=(target-this.speed)*-Math.expm1(-24*dt)
    const lane=this.offset<0?-1:1
    const push=a.carry*lane
    const distance=(this.speed/Math.hypot(1,a.slope)+push)*dt
    const s=clamp(this.s+distance,0,this.route.length)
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
    const fromStart=this.inbound?s:this.route.length-s
    const half=Math.min(b.half,.08+(this.route.length-fromStart)*.65,this.startOffset+.08+fromStart*.65)
    const resolved=resolveHallCollision(this.route.hall,s,clamp(offset,-half,half))
    const nextS=clamp(resolved.s,0,this.route.length)
    const nextFromStart=this.inbound?nextS:this.route.length-nextS
    const nextHalf=Math.min(this.route.sample(nextS).half,.08+(this.route.length-nextFromStart)*.65,this.startOffset+.08+nextFromStart*.65)
    this.offset=clamp(resolved.offset,-nextHalf,nextHalf)
    const q=this.route.sample(nextS,this.offset)
    p.bearing+=q.bearing-a.bearing
    const tilt=.62*Math.atan(q.slope)*Math.cos(angle)
    const adjust=(tilt-this.tilt)*-Math.expm1(-4*dt)
    p.pitch=clamp(p.pitch+adjust,-1.34,1.34)
    this.tilt+=adjust
    this.s=nextS
    p.x=q.x;p.y=q.y;p.z=q.z
    if(nextS===0&&distance<0)this.reached='street'
    if(nextS===this.route.length&&distance>0)this.reached='platform'
  }
}
