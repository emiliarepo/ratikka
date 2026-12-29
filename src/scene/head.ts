import {Quaternion,Vector3,type Camera,type Object3D} from 'three'
import {Balance,type Posture} from '../core/balance.js'
import {angle,clamp} from '../core/route.js'
import {Spring} from '../core/spring.js'
import type {Suspension} from '../core/suspension.js'
import type {Springs} from '../vehicles/springs.js'

/** Share of the lean and nod of the car that reaches the eyes. The neck and the eyes hold on to the world for the rest. */
const PASSED=.3
/** Radians that the head tips for each metre it is thrown. */
const NOD=.24,TILT=.2
/** Seconds that a driver looks ahead in a bend, how much of the turn the eyes take, and the most in radians. */
const AHEAD=1.7,TAKE=.34,MOST=.085
const local=new Vector3(),turn=new Quaternion(),frame=new Quaternion(),axis=new Vector3()

/** The head of the player aboard a car on its springs. */
export class Head{
  private readonly balance:Balance
  private car?:Suspension
  private readonly gaze=new Spring(3.2)
  constructor(posture:Posture){this.balance=new Balance(posture)}
  /** Nobody is aboard. */
  leave(){
    this.car?.loads.delete(this.balance)
    this.car=undefined
    this.balance.rest()
    this.gaze.set(0)
  }
  /** Move the eye from its place in the car to where the head is by now. A `level` eye has only the heading of the car so far. */
  ride(eye:Camera,sections:readonly {group:Object3D}[],springs:Springs,posture:Posture,level=false){
    const {balance}=this
    if(this.car!==springs.car){
      this.leave()
      this.car=springs.car
      springs.car.loads.add(balance)
    }
    balance.posture=posture
    let body=balance.body
    const inside=(i:number)=>sections[i]&&Math.abs(sections[i].group.worldToLocal(local.copy(eye.position)).z)<=springs.car.bodies[i].length/2
    if(!inside(body))body=Math.max(0,sections.findIndex((_,i)=>inside(i)))
    const {group}=sections[body],{pitch,yaw,roll,rock}=springs.car.bodies[body]
    group.worldToLocal(local.copy(eye.position))
    balance.body=body
    balance.along=-local.z
    balance.high=local.y
    eye.position.add(local.set(balance.right,balance.up,-balance.forward).applyQuaternion(frame.copy(group.quaternion)))
    // Small turns add up, so one axis can hold all of them.
    const passed=PASSED-(level?0:1)
    axis.set(passed*pitch-NOD*balance.forward,(PASSED-1)*yaw,passed*(roll+rock)-TILT*balance.right)
    const by=axis.length()
    if(by<1e-7)return
    turn.setFromAxisAngle(axis.divideScalar(by).applyQuaternion(frame),by)
    eye.quaternion.premultiply(turn)
  }
  /** Look into the bend ahead, as whoever drives does. `aside` is how far the player looks away from the road. */
  lead(eye:Camera,run:(s:number)=>{bearing:number},s:number,velocity:number,dt:number,aside:number){
    const far=clamp(Math.abs(velocity)*AHEAD,0,24)*Math.sign(velocity),here=run(s).bearing
    const goal=clamp(angle(here,run(s+far).bearing)*TAKE,-MOST,MOST)*Math.max(0,Math.cos(aside))
    this.gaze.step(goal,dt)
    eye.quaternion.premultiply(turn.setFromAxisAngle(axis.set(0,1,0),-this.gaze.value))
  }
}
