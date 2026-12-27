import {clamp} from './route.js'
import type {Walker,WalkGround,WalkInput} from './stride.js'

/** One cyclist on the same fixed clock and contact surface as a walker.
 * Bearing is the heading requested by the hands. The wheels follow it. */
export class Bicycle{
  speed=0
  lean=0
  crank=0
  wheel=0
  bar=0
  private grade=0
  private steering=0
  constructor(public heading:number){}

  step<P extends Walker&{y:number}>(p:P,input:WalkInput,dt:number,ground:WalkGround<P>){
    const pedal=clamp(input.forward??0,-1,1)
    const effort=Math.max(0,pedal)
    const brake=Math.max(0,-pedal)
    const target=input.run?7.4:5.6
    const thrust=effort*clamp((target-this.speed)*1.3,0,input.run?2.45:1.75)
    // A stopped rider has a foot down. Push off in a low gear even on steep paving.
    const push=effort*Math.max(0,1-this.speed/1.6)*1.5
    const resistance=.09+.008*this.speed**2
    const acceleration=thrust+push-4.8*brake-resistance-9.81*this.grade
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
    this.bar=Math.atan(1.11*yaw/Math.max(3.2,this.speed))
    const middle=this.heading+yaw*dt/2
    this.heading+=yaw*dt
    p.bearing=this.heading+aim-clamp(aim*7,-rate,rate)*dt
    this.lean+=(Math.atan(this.speed*yaw/9.81)-this.lean)*(1-Math.exp(-dt*8))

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
    if(effort)this.crank+=moved*2*Math.PI/5.2
  }
}
