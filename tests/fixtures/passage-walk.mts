import {isTapiolaH,tapiolaH} from '../../web/stations/metro/tapiola/h-route.js'
import {runSpeed,walkSpeed,type WalkInput} from '../../web/core/stride.js'
import {clamp} from '../../web/core/route.js'
import {KompassWalk,kompassDoors,kompassStation} from './kompass-walk.mjs'
import type {MetroWalker} from '../../web/travel/metro/journey.js'
import {harbourMouth} from '../../web/stations/metro/ruoholahti/junction.js'
import type {TicketHall} from '../../web/stations/parts/passage/hall.js'
import type {PassageLayout as Layout} from '../../web/stations/parts/passage/layout.js'

export type {Layout}
const pointPosition=({x,y,z}:{x:number;y:number;z:number})=>({x,y,z})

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

export function resolveHallCollision(
  hall:TicketHall|undefined,
  s:number,
  offset:number,
  radius=.3,
):{s:number;offset:number}{
  if(!hall||s<hall.start-1||s>hall.end+1)return {s,offset}
  let curS=s,curO=offset
  for(const obs of hall.obstacles){
    const ds=curS-obs.s
    const dO=curO-obs.offset
    const limS=obs.halfS+radius
    const limO=obs.halfOffset+radius
    if(Math.abs(ds)<limS&&Math.abs(dO)<limO){
      const penS=limS-Math.abs(ds)
      const penO=limO-Math.abs(dO)
      if(penO<=penS){
        curO=obs.offset+(dO>=0?limO:-limO)
      }else{
        curS=obs.s+(ds>=0?limS:-limS)
      }
    }
  }
  return {s:curS,offset:curO}
}

const harbourWall=(start:number,s:number,wide:number)=>s<start+harbourMouth.corner?harbourMouth.side:wide

// Coordinates run from the street towards the platform. Keep the look
// direction relative to the passage as it bends, including when backing up.
export class PassageWalk {
  s:number
  offset=0
  reached?:'street'|'platform'
  private liftTrip?:{from:number;to:number;time:number;offset:number}
  private tilt=0
  private speed=0
  private sideLeg=false
  private finalStreet?:string
  private startOffset:number
  private compass?:KompassWalk

  constructor(public route:Layout,public entrance:string,readonly inbound:boolean,p:MetroWalker,
              private readonly localRoute?:(entrance:string)=>Layout|undefined,
              private readonly steadyLook=false,
              private readonly permittedKeilaStreet?:string){
    this.s=inbound?0:route.length
    const link=route.keila?.link??route.harbour
    this.sideLeg=!!(inbound&&link&&entrance===link.b)
    const start=route.sample(this.s)
    if(this.steadyLook&&inbound&&(route.keila||route.aalto||this.steadyHelma)){
      const mouth=route.keila&&this.sideLeg?route.keila.link.side(0):start
      if(!this.sideLeg||route.keila)
        this.s=clamp((p.x-mouth.x)*Math.sin(mouth.bearing)-(p.z-mouth.z)*Math.cos(mouth.bearing),0,.25)
    }
    const a=this.sideLeg?link!.side(this.s):route.sample(this.s)
    this.offset=clamp((p.x-a.x)*Math.cos(a.bearing)+(p.z-a.z)*Math.sin(a.bearing),-.95,.95)
    this.startOffset=Math.abs(this.offset)
    if(!this.freeKompass&&!this.steadyLook)p.bearing=a.bearing+(inbound?0:Math.PI)
  }
  private get steadyHelma(){return this.steadyLook&&this.route.entrance===tapiolaH&&!!this.route.lift&&isTapiolaH(this.route.station)}
  private get freeKompass(){return this.route.station.id===kompassStation&&this.localRoute!==undefined}
  get inKompassitaso(){return !!this.compass}
  get remaining(){
    const keila=this.route.keila?.link,hub=keila??this.route.harbour
    if(hub&&this.sideLeg)return this.inbound?hub.sideLength-this.s+this.route.length-hub.gateS+(keila?.gateD??this.route.harbour!.gateZ):this.s
    return this.inbound?this.route.length-this.s:this.s
  }
  get exitEntrance(){
    const hub=this.route.keila?.link??this.route.harbour
    return this.finalStreet??(hub?(this.sideLeg?hub.b:hub.a):this.entrance)
  }
  get inSideCorridor(){return this.sideLeg}
  get exitLabel(){return (this.route.keila?.link??this.route.harbour)?.street(this.exitEntrance).label??this.route.label}
  skipToStreet(){
    const link=this.route.keila?.link
    this.finalStreet=link?(this.sideLeg?link.b:link.a):(this.sideLeg?this.route.harbour?.b:this.entrance)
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
  get liftGoing(){return !!this.liftTrip}
  get liftPrompt(){
    const l=this.route.lift
    if(!l||this.liftTrip||this.reached)return
    if(Math.abs(this.s-l.top)<.002)return 'Take lift to ticket hall'
    if(Math.abs(this.s-l.bottom)<.002)return 'Take lift to Helmakuja'
  }
  useLift(){
    const l=this.route.lift
    if(!l||!this.liftPrompt)return false
    const down=Math.abs(this.s-l.top)<.002
    this.liftTrip={from:down?l.top:l.bottom,to:down?l.bottom:l.top,time:0,offset:this.offset}
    this.s=this.liftTrip.from
    this.speed=0
    return true
  }
  liftPose(){
    const l=this.route.lift
    if(!l)return
    const phase=this.liftTrip,span=l.duration,dwell=.72
    if(!phase)return {y:this.route.sample(this.s<=l.top?l.top:l.bottom).y,door:1}
    const t=phase.time
    return {y:this.route.sample(this.s).y,door:t<dwell?1-t/dwell:t>span-dwell?(t-span+dwell)/dwell:0}
  }
  step(p:MetroWalker,input:WalkInput,dt:number){
    if(this.reached)return
    if(this.compass){
      const gate=this.compass.step(p,input,dt)
      if(!gate)return
      const next=gate==='metro'?this.route:this.localRoute?.(kompassDoors[gate==='A'?0:1])
      if(!next)return
      this.route=next;this.entrance=next.entrance
      this.s=gate==='metro'?next.hall!.end+.003:next.flights[1].s+next.flights[1].run-.003
      const a=next.sample(this.s)
      this.offset=(p.x-a.x)*Math.cos(a.bearing)+(p.z-a.z)*Math.sin(a.bearing)
      this.startOffset=Math.max(this.startOffset,Math.abs(this.offset))
      this.speed=0
      this.compass=undefined
      return
    }
    const lift=this.route.lift,trip=this.liftTrip
    if(lift&&trip){
      p.bearing+=(input.turn??0)*dt
      const old=this.route.sample(trip.from).bearing
      trip.time=Math.min(lift.duration,trip.time+dt)
      const t=clamp((trip.time-.72)/(lift.duration-1.44),0,1)
      // Continuous cabin height; stationary horizontally; keep controls
      // disabled until the landing doors reopen at the destination.
      this.s=trip.from+(trip.to-trip.from)*t*t*(3-2*t)
      p.x=lift.x+Math.cos(old)*trip.offset;p.y=this.route.sample(this.s).y;p.z=lift.z+Math.sin(old)*trip.offset
      if(trip.time>=lift.duration){
        this.s=trip.to
        const now=this.route.sample(this.s)
        this.offset=trip.offset*Math.cos(old-now.bearing)
        if(!this.steadyHelma)p.bearing+=Math.atan2(Math.sin(now.bearing-old),Math.cos(now.bearing-old))
        this.liftTrip=undefined
      }
      return
    }
    if(this.route.keila){this.stepKeila(p,input,dt);return}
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
    if(lift){
      if(this.s<=lift.top&&s>lift.top){s=lift.top;this.speed=0}
      if(this.s>=lift.bottom&&s<lift.bottom){s=lift.bottom;this.speed=0}
    }
    if(this.freeKompass){
      const main=this.route.hall!.end
      const side=this.route.flights[1].s+this.route.flights[1].run
      if(this.s>=main&&s<main||this.s<=side&&s>side){
        const gate=this.s>=main?'metro':this.entrance===kompassDoors[0]?'A':'B'
        this.compass=new KompassWalk(this.route,p,gate)
        this.s=(main+side)/2
        this.speed=0
        return
      }
    }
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
      return Math.min(this.route.sample(u).half,(lift?0:.08)+(this.route.length-fromStart)*.65,this.startOffset+.08+fromStart*.65)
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
    // Verified physical Aalto and Helmakuja walks preserve the player's
    // heading and tilt; the rails and common hall still constrain motion.
    if(!this.freeKompass&&!this.steadyHelma&&!(this.steadyLook&&this.route.aalto)){
      p.bearing+=q.bearing-a.bearing
      const tilt=.62*Math.atan(q.slope)*Math.cos(angle)
      const adjust=(tilt-this.tilt)*-Math.expm1(-4*dt)
      p.pitch=clamp(p.pitch+adjust,-1.34,1.34)
      this.tilt+=adjust
    }
    this.s=nextS
    p.x=q.x;p.y=q.y;p.z=q.z
    if(nextS===0&&distance<0){this.finalStreet=hub?.a;this.reached='street'}
    if(nextS===this.route.length&&distance>0)this.reached='platform'
  }
  private stepKeila(p:MetroWalker,input:WalkInput,dt:number){
    const plan=this.route.keila!,link=plan.link
    const a=this.sideLeg?link.side(this.s,this.offset):plan.sample(this.s,this.offset)
    p.bearing+=(input.turn??0)*dt
    const angle=p.bearing-a.bearing,forward=input.forward??0,right=input.right??0
    const pace=(input.run?runSpeed:walkSpeed)/Math.max(1,Math.hypot(forward,right))
    const want=pace*(forward*Math.cos(angle)-right*Math.sin(angle))
    const across=pace*(forward*Math.sin(angle)+right*Math.cos(angle))
    this.speed+=(want-this.speed)*-Math.expm1(-24*dt)
    const lane=(d:number)=>Math.abs(d)<.055?(this.speed>=0?.9:-.9):
      [-2.7,-.9,.9].reduce((best,n)=>Math.abs(n-d)<Math.abs(best-d)?n:best)
    const laneCentre=lane(this.offset)
    const belt=a.carry*(laneCentre>0?1:-1)
    const travel=(this.speed/Math.hypot(1,a.slope)+belt)*dt
    const S=this.s+travel,D=this.offset+across*dt
    if(this.sideLeg){
      const s=clamp(S,0,link.sideLength)
      const admitted=this.inbound&&this.entrance===link.b&&travel>=0?this.startOffset:0
      const max=Math.min(link.side(s).half-.29,.08+s*.65+admitted)
      const d=clamp(D,-max,max)
      if(S>=link.sideLength){
        this.sideLeg=false
        this.s=link.gateS+link.sign*d
        this.offset=link.sign*(link.gateD-(S-link.sideLength))
        this.speed=link.sign*across
        Object.assign(p,pointPosition(plan.sample(this.s,this.offset)))
        return
      }
      this.s=clamp(S,0,link.sideLength)
      this.offset=d
      if(S<=0&&travel<0&&(!this.permittedKeilaStreet||this.permittedKeilaStreet===link.b)){this.finalStreet=link.b;this.reached='street'}
    }else{
      const limit=link.gateD,l=link.sign
      const fromD=this.offset*l,toD=D*l
      if(fromD<=limit&&toD>=limit&&toD>fromD){
        const cut=this.s+travel*(limit-fromD)/(toD-fromD)
        if(Math.abs(cut-link.gateS)<=link.gateHalf-.29){
          this.sideLeg=true
          this.s=link.sideLength-(toD-limit)
          this.offset=l*(cut-link.gateS)
          this.speed=-l*across
          Object.assign(p,pointPosition(link.side(this.s,this.offset)))
          return
        }
      }
      const s=clamp(S,0,plan.length),b=plan.sample(s)
      const seize=a.carry?laneCentre:lane(D)
      let d=a.carry||b.carry?clamp(D,seize-.57,seize+.57):D
      if(!a.carry&&!b.carry&&Math.abs(this.speed)>.06){
        for(const f of plan.flights){
          const remaining=this.speed>0?f.s-s:s-f.s-f.run
          if(remaining<0||remaining>1.82)continue
          const t=1-remaining/1.82
          const goal=clamp(D,seize-.56,seize+.56)
          d=D+(goal-D)*t
        }
      }
      const onMouth=Math.abs(s-link.gateS)<=link.gateHalf-.29
      // A curb-free throat meets both the packed foot apron and the
      // platform threshold at the centreline. Let an entering person
      // keep the offset at which they actually crossed the opening.
      const admittedStreet=this.inbound&&this.entrance===link.a&&travel>=0?this.startOffset:0
      const admittedDeck=!this.inbound&&travel<=0?this.startOffset:0
      const width=Math.min(b.half,.08+s*.65+admittedStreet,.08+(plan.length-s)*.65+admittedDeck)
      if(onMouth&&d*l>0)d=clamp(d*l,0,limit)*l
      else if(this.offset*l>width&&d*l>width
        &&Math.abs(this.s-link.gateS)<link.gateHalf-.29){
        // A walker already between the jamb faces cannot slide through
        // the adjacent wall while passing along the opening.
        this.s=link.gateS+Math.sign(travel)*(link.gateHalf-.29)-Math.sign(travel)*.001
        this.offset=l*Math.min(limit,Math.max(width,d*l))
        Object.assign(p,pointPosition(plan.sample(this.s,this.offset)))
        return
      }else d=clamp(d,-width,width)
      const r=resolveHallCollision(plan.hall,s,d)
      this.s=clamp(r.s,0,plan.length)
      this.offset=r.offset
      if(S<=0&&travel<0&&(!this.permittedKeilaStreet||this.permittedKeilaStreet===link.a)){this.finalStreet=link.a;this.reached='street'}
      if(S>=plan.length&&travel>0)this.reached='platform'
    }
    const q=this.sideLeg?link.side(this.s,this.offset):plan.sample(this.s,this.offset)
    if(!this.steadyLook){
      p.bearing+=Math.atan2(Math.sin(q.bearing-a.bearing),Math.cos(q.bearing-a.bearing))
      const tilt=.54*Math.atan(q.slope)*Math.cos(angle),dy=(tilt-this.tilt)*-Math.expm1(-4*dt)
      p.pitch=clamp(p.pitch+dy,-1.34,1.34)
      this.tilt+=dy
    }
    Object.assign(p,pointPosition(q))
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
