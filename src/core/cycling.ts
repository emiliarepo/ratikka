import {clamp,smooth} from './route.js'
import type {Walker,WalkGround,WalkInput} from './stride.js'

/** One cyclist on the same fixed clock and contact surface as a walker.
 * Bearing is the heading requested by the hands. The wheels follow it. */
export class Bicycle{
  speed=0
  lean=0
  crank=0
  wheel=0
  private down=0
  private safe=1
  private turning=0
  bar=0
  pedalling=false
  effort=0
  surface:'paved'|'setts'|'snow'|'gravel'='paved'
  railHits=0
  private onRail=false
  private jolt=0
  // Seconds caught in the groove. After a fall the tyre must leave it to catch again.
  private groove:number|undefined=0
  contact(rail:'crossing'|'groove'|undefined,dt:number,wet:boolean){
    if(rail!=='groove')this.groove=0
    else if(this.groove!==undefined){
      this.groove=this.canSlip?this.groove+dt:0
      if(this.groove>=(wet?.6:.75)){
        this.slip()
        this.groove=undefined
      }
    }
    const crossing=rail==='crossing'
    if(crossing&&!this.onRail&&this.speed>.4){
      this.railHits++
      this.jolt=1
    }
    this.onRail=crossing
  }
  get shake(){
    const setts=this.surface==='setts'?.005*Math.min(1,this.speed/3)*Math.sin(7*this.wheel):0
    return setts+.014*this.jolt*Math.sin((1-this.jolt)*Math.PI*2)
  }
  recover(){
    this.down=0
    this.safe=1.5
    this.lean=this.steering=this.turning=this.bar=0
  }
  get fallen(){return this.down>0}
  get drop(){
    const t=2-this.down
    return Math.max(0,Math.min(1,(t-.22)*2.5,this.down*1.6))
  }
  private get canSlip(){return !this.safe&&!this.down&&this.speed>=2.1}
  slip(){
    if(!this.canSlip)return
    this.down=2
    this.speed=0
    this.grade=0
  }
  private grade=0
  private steering=0
  constructor(public heading:number,initial?:{speed:number;down:number}){
    if(initial){this.speed=initial.speed;this.down=initial.down}
  }
  save(){return {heading:this.heading,speed:this.speed,down:this.down}}

  private bell?:{x:number;y:number;z:number;tx:number;tz:number;time:number}
  ring(p:{x:number;y:number;z:number},time:number){
    if(this.bell&&time-this.bell.time<.28)return
    this.bell={x:p.x,y:p.y,z:p.z,tx:Math.sin(this.heading),tz:-Math.cos(this.heading),time}
  }
  /** The bell was heard ahead of the bike. Keep that line fixed as the rider turns. */
  detour<P extends {x:number;z:number}>(p:P,y:number,time:number,ground:{surface(x:number,z:number,y:number):{blocked:boolean;y:number;kind:string}}){
    const b=this.bell
    if(!b)return p
    const age=time-b.time
    if(age>=2.6){this.bell=undefined;return p}
    if(age<=.12||Math.abs(y-b.y)>1.2)return p
    const x=p.x-b.x,z=p.z-b.z,along=x*b.tx+z*b.tz,side=z*b.tx-x*b.tz
    if(along<0||along>10||Math.abs(side)>=1.2)return p
    const ease=smooth((age-.12)/.65)*smooth((2.6-age)/.75)*smooth((10-along)/2)
    const step=(side<0?-1:1)*(1.2-Math.abs(side))*ease
    const q={...p,x:p.x-b.tz*step,z:p.z+b.tx*step}
    const floor=ground.surface(q.x,q.z,y)
    if(floor.blocked||Math.abs(floor.y-y)>.18||!['pavement','setts','path','gravel'].includes(floor.kind))return p
    return q
  }

  step<P extends Walker&{y:number}>(p:P,input:WalkInput,dt:number,ground:WalkGround<P>,grip=1){
    this.jolt=Math.max(0,this.jolt-8*dt)
    this.pedalling=false
    this.effort*=Math.exp(-dt*8)
    this.safe=Math.max(0,this.safe-dt)
    if(this.down>0){
      this.down=this.down<=dt+1e-9?0:this.down-dt
      const t=2-this.down
      this.lean=.18*Math.sin(t*23)*Math.max(0,1-t*2)+this.drop*1.18
      if(!this.down)this.recover()
      return
    }
    const pedal=clamp(input.forward??0,-1,1)
    const effort=Math.max(0,pedal)
    const brake=Math.max(0,-pedal)
    const target=input.run?7.4:5.6
    const thrust=effort*clamp((target-this.speed)*1.3,0,input.run?2.45:1.75)
    // A stopped rider has a foot down. Push off in a low gear even on steep paving.
    const push=effort*Math.max(0,1-this.speed/1.6)*1.5
    const resistance=.09+.008*this.speed**2
    const acceleration=thrust+push-4.8*grip*brake-resistance-9.81*this.grade
    this.speed=this.speed||effort?clamp(this.speed+acceleration*dt,0,12):0

    // At rest either foot can balance the bike. At speed limit lateral acceleration.
    const hand=clamp((input.right??0)+(input.turn??0)/2,-1,1)
    // A thumb can stray a few pixels while holding forward. Keep straight near centre.
    const travel=Math.max(0,(Math.abs(hand)-.075)/.925)
    const steer=Math.sign(hand)*travel*(.56+.44*travel)
    this.steering+=(steer-this.steering)*(1-Math.exp(-dt*12))
    const rate=Math.min(2.2,4.2/Math.max(1,this.speed))
    const error=p.bearing-this.heading
    const aim=clamp(Math.atan2(Math.sin(error),Math.cos(error)),-.85,.85)
    const yaw=clamp(this.steering*rate+aim*7,-rate,rate)
    // The bars and frame rock without taking steering away from the rider.
    const wobble=this.groove?Math.sin(5*Math.PI*this.groove):0
    this.bar=Math.atan(1.11*yaw/Math.max(3.2,this.speed))+.16*wobble
    this.turning=Math.abs(yaw)*this.speed>3.5?this.turning+dt:0
    if(grip<.6&&this.speed>3.5&&this.turning>1){
      this.slip()
      if(this.fallen)return
    }
    const middle=this.heading+yaw*dt/2
    this.heading+=yaw*dt
    p.bearing=this.heading+aim-clamp(aim*7,-rate,rate)*dt
    this.lean+=(Math.atan(this.speed*yaw/9.81)+.24*wobble-this.lean)*(1-Math.exp(-dt*8))

    const distance=this.speed*dt
    if(!distance)return
    const {x,y,z}=p
    if(!ground.move(p,Math.sin(middle)*distance,-Math.cos(middle)*distance,true)){
      this.speed=0
      this.grade=0
      return
    }
    const moved=Math.hypot(p.x-x,p.z-z)
    this.speed=Math.min(this.speed,moved/dt)
    const slope=clamp((p.y-y)/Math.max(.001,moved),-.25,.25)
    this.grade+=(slope-this.grade)*(1-Math.exp(-moved/.8))
    this.wheel+=moved/.344
    this.pedalling=effort>0&&moved>0
    if(this.pedalling){
      this.crank+=moved*2*Math.PI/5.2
      this.effort+=effort*(1-Math.exp(-dt*8))
    }
  }
}
