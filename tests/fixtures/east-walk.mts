import {stepWalker,type WalkInput} from '../../web/core/stride.js'
import {crossedStreetPortal,type StreetThreshold} from '../../web/stations/parts/access/street-portal.js'
import {stationStep,type StationContact} from '../../web/stations/parts/access/walk-surface.js'
import type {MetroWalker} from '../../web/travel/metro/journey.js'
import type {Point} from '../../web/stations/parts/platforms/frame.js'
import {siiliLiftCar,siiliLiftMotion} from '../../web/stations/metro/siilitie/lift.js'
import {siiliLocal,siiliStudyLevels} from '../../web/stations/metro/siilitie/survey.js'
import type {EastLift,EastPoseProof} from '../../web/stations/metro/admission/scene.js'
import {doorwayOffsets,metres,type AccessRoute,type Deck} from '../../web/stations/metro/admission/geometry.js'
import {ITAKESKUS,itisLocal,streetY} from '../../web/stations/metro/itakeskus/layout.js'

type Level='street'|'hall'
const point=(p:MetroWalker):Point=>[p.x,p.y,p.z]
const finite=(xs:readonly number[])=>xs.every(Number.isFinite)
const end=(p:boolean)=>p?'platform':'street'
const stance=(i:0|1):Level=>i===0?'street':'hall'
const flip=(i:0|1):0|1=>i===0?1:0
const distance=(p:Point,a:Point,b:Point)=>{
  const u=b[0]-a[0],v=b[2]-a[2],d=u*u+v*v
  const t=d>1e-10?Math.max(0,Math.min(1,((p[0]-a[0])*u+(p[2]-a[2])*v)/d)):0
  return {xz:Math.hypot(p[0]-a[0]-u*t,p[2]-a[2]-v*t),y:a[1]+(b[1]-a[1])*t}
}
const stableFoot=(shape:EastPoseProof,p:Point)=>{
  const y=shape.floor(p,p[0],p[2])
  return y!==undefined&&(Math.abs(y-p[1])<=.020||shape.checkpointSeam?.(p)===true)
}
export type EastCheckpoint={
  v:1;asset:string;entrance:string;deck:Deck;inbound:boolean;leg:0|1;liftAt?:Level
}
export function readEastCheckpoint(value:unknown):EastCheckpoint|undefined{
  if(!value||typeof value!=='object'||Array.isArray(value))return
  const v=value as Partial<EastCheckpoint>
  if(v.v!==1||typeof v.asset!=='string'||!/^[a-f0-9]{64}$/.test(v.asset)||
     typeof v.entrance!=='string'||!/^n\d{1,15}$/.test(v.entrance)||
     (v.deck!==0&&v.deck!==1)||(v.leg!==0&&v.leg!==1)||typeof v.inbound!=='boolean'||
     v.liftAt!==undefined&&v.liftAt!=='street'&&v.liftAt!=='hall')return
  return v as EastCheckpoint
}
export function approachCrossed(route:AccessRoute,before:Point,now:Point){
  // Actual threshold crossing on its supported level. Never collect a
  // nearby player below a deck or merely viewing the other side of a wall.
  const a=doorwayOffsets(route,before),b=doorwayOffsets(route,now)
  return Math.abs(before[1]-route.street[1])<.18&&Math.abs(now[1]-route.street[1])<.18&&
    a.s>=-.024&&a.s-b.s>.003&&b.s<=.024&&b.s>-.20&&Math.max(Math.abs(a.d),Math.abs(b.d))<=.44
}
export function fitsEastLeg(route:AccessRoute,p:Point,leg:0|1){
  const chain=route.legs[leg]
  if(!chain||!finite(p))return false
  const start=leg===0?[route.outside,...chain]:chain
  // Bound locomotion to the approved authored corridor, and reject a
  // distant deck even if its x/z happen to be directly over this leg.
  for(let i=1;i<start.length;i++){
    const q=distance(p,start[i-1],start[i])
    // The authored escalator's comb/crest eases within its trace.
    // The true floor comes from the actual mesh, not this linear envelope.
    if(q.xz<=.55&&Math.abs(q.y-p[1])<=.51)return true
  }
  return false
}

export class EastWalk {
  leg:0|1
  finished?:'street'|'platform'
  private readonly speed={x:0,z:0}
  private boarded=false
  private lastLift=0
  private platformArmed=false
  constructor(private path:AccessRoute,readonly inbound:boolean,readonly shape:EastPoseProof,
    readonly lift?:EastLift,leg?:0|1,private readonly streetGate?:StreetThreshold,
    private readonly fit=fitsEastLeg){
    this.leg=leg??(inbound?0:path.lift?1:0)
    if(!!path.lift!==!!lift||!path.legs[this.leg])throw Error('Missing east access leg')
    if(lift)shape.lift?.(lift.state())
  }
  get route(){return this.path}
  get walkVelocity(){return {...this.speed}}
  adoptWalkVelocity(velocity:{x:number;z:number}){Object.assign(this.speed,velocity)}
  otherBank(next:AccessRoute,p:MetroWalker,change=false){
    const from=this.route,q=point(p),[x,y,z]=itisLocal(q)
    // Only the actual attached A/B ticket hall lies on both itineraries.
    // C/D are different passages; no platform or level jumps; use while
    // entering from street, not to change destination halfway out.
    if(!this.inbound||this.finished||from.station!==ITAKESKUS||next.station!==from.station||
       from.id!==next.id||from.deck===next.deck||!['A','B'].includes(from.door)||
       x<=-34||x>=-12.65||z<10.85||z>11.80||Math.abs(y-streetY)>.035||
       !fitsEastLeg(from,q,0)||!fitsEastLeg(next,q,0)||
       this.shape.floor(q,p.x,p.z)===undefined)return false
    if(change)this.path=next
    return true
  }
  get level(){return stance(this.leg)}
  get remaining(){
    return this.route.legs.slice(this.inbound?this.leg:0,this.inbound?2:this.leg+1).reduce(
      (n,points)=>n+points.slice(1).reduce((s,p,i)=>s+metres(p,points[i]),0),0)
  }
  private inCabin(p:Point){
    const [x,,z]=siiliLocal(p),c=siiliLiftCar
    return x>=c.x-.64&&x<=c.lowerThreshold-.22&&z>=c.z-.59&&z<=c.upperThreshold-.22
  }
  private atLift(p:Point){
    if(!this.lift)return false
    const base=siiliLiftCar
    const [x,y,z]=siiliLocal(p), floor=this.leg===0?siiliStudyLevels.b:siiliStudyLevels.platform
    if(Math.abs(y-floor)>.16||this.inCabin(p))return false
    return this.leg===0?x>=base.lowerThreshold-.02&&x<=base.lowerThreshold+.78&&Math.abs(z-base.z)<.57:
      z>=base.upperThreshold-.02&&z<=base.upperThreshold+.78&&Math.abs(x-base.x)<.54
  }
  prompt(p:MetroWalker){
    if(!this.lift||this.finished)return
    const row=this.lift.state(),at=this.level
    if(row.phase!=='idle')return
    const q=point(p)
    if(this.inCabin(q)&&row.available===at&&!this.boarded)
      return at==='street'?'Ride lift to ticket hall':'Ride lift to street'
    if(this.atLift(q)&&row.available!==at&&!this.boarded)return 'Call lift'
  }
  useLift(p:MetroWalker){
    const text=this.prompt(p)
    if(!this.lift||!text)return false
    if(text==='Call lift')return this.lift.summon(this.level)
    if(!this.lift.ride(stance(flip(this.leg)),true))return false
    this.speed.x=this.speed.z=0
    this.lastLift=0;this.boarded=true
    return true
  }
  checkpoint(asset:string,p:MetroWalker):EastCheckpoint|undefined{
    if(this.finished||this.boarded||this.lift&&this.lift.state().phase!=='idle')return
    if(!this.fit(this.route,point(p),this.leg)||!stableFoot(this.shape,point(p)))return
    const liftAt=this.lift?.state().available
    return {v:1,asset,entrance:this.route.id,deck:this.route.deck,inbound:this.inbound,leg:this.leg,...(liftAt?{liftAt}:{})}
  }
  static restore(route:AccessRoute,shape:EastPoseProof,saved:EastCheckpoint,p:MetroWalker,streetGate?:StreetThreshold,fit=fitsEastLeg){
    if(route.id!==saved.entrance||route.deck!==saved.deck||!fit(route,point(p),saved.leg)||!!saved.liftAt!==!!route.lift)
      return
    const l=route.lift?siiliLiftMotion(siiliStudyLevels,saved.liftAt):undefined
    const walk=new EastWalk(route,saved.inbound,shape,l,saved.leg,streetGate,fit)
    if(!stableFoot(shape,point(p))||l&&walk.inCabin(point(p))&&saved.liftAt!==walk.level)
      return
    return walk
  }
  move(p:MetroWalker,dx:number,dz:number){
    const to=stationStep(this.shape,p,p.x+dx,p.z+dz,(_from,to)=>Math.abs(to[1]-p.y)<=.203&&
      this.fit(this.route,to,this.leg))
    if(!to)return false
    // A geometrically open or narrow door slot never substitutes for the
    // selected lift car being parked with its doors fully open.
    const riding=this.lift?.state()
    if(riding&&this.inCabin(to)!==this.inCabin(point(p))&&riding.available!==this.level)return false
    ;[p.x,p.y,p.z]=to
    if(this.lift&&this.boarded&&!this.inCabin(to)&&this.lift.leave()){
      this.boarded=false;this.lastLift=0
    }
    return true
  }
  step(p:MetroWalker,input:WalkInput,dt:number){
    if(this.finished||!(dt>0&&dt<=.068)||!finite([p.x,p.y,p.z,p.bearing,p.pitch]))return
    const l=this.lift
    if(l){
      const car=l.step(dt)
      this.shape.lift?.(car)
      if(this.boarded&&car.passengerY!==undefined&&car.phase!=='idle'){
        // Keep the walker's actual X/Z, view direction and lateral stand.
        p.y=car.passengerY;p.bearing+=(input.turn??0)*dt
        this.lastLift=0
        return
      }
      if(this.boarded&&car.available&&this.lastLift===0){
        this.leg=car.available==='street'?0:1
        p.y=car.y
        this.lastLift=1
      }
    }
    const before=point(p)
    if(this.inbound||metres(before,this.route.landing)>.275)this.platformArmed=true
    stepWalker(p,this.speed,input,dt,this)
    const now=point(p)
    if(l&&this.boarded&&!this.inCabin(now)&&l.leave()){
      this.boarded=false;this.lastLift=0
    }
    if(metres(before,now)<.001)return
    if(this.platformArmed&&(!l||this.leg===1)&&metres(now,this.route.landing)<.17&&
       Math.abs(p.y-this.route.landing[1])<.075){
      // A person opening an exit beside a landing may initially step toward
      // its exact centre. Don't instantly send them back to the platform.
      // Moving away and turning back from inside the access still works.
      const prev=this.route.lift?this.route.legs[1]:this.route.legs[0]
      if(metres(before,prev.at(-1)!)>metres(now,prev.at(-1)!))this.finished=end(true)
    }else if(this.leg===0){
      if(this.streetGate){
        if(crossedStreetPortal(this.streetGate,before,now,false))this.finished=end(false)
        return
      }
      const {street,outward}=this.route
      const axis=([x,,z]:Point)=>(x-street[0])*Math.sin(outward)-(z-street[2])*Math.cos(outward)
      if(axis(before)<.067&&axis(now)>=.067&&Math.abs(now[1]-street[1])<.18)this.finished=end(false)
    }
  }
}
