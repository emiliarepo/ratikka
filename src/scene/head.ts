import {Quaternion,Vector3,type Camera,type Object3D} from 'three'
import {Neck,type Posture} from '../core/balance.js'
import {angle,clamp} from '../core/route.js'
import {Spring} from '../core/spring.js'
import type {Suspension} from '../core/suspension.js'
import type {Springs} from '../vehicles/springs.js'

/** Share of the lean and nod of the car that reaches the eyes. The neck and the eyes hold on to the world for the rest. */
const PASSED=.42
/** The seconds in which most of a lean of the car that lasts is gone from the view. The neck finds the horizon again, also in a long bend. */
const LEVEL=.45
/** Seconds that a driver looks ahead in a bend, how much of the turn the eyes take, and the most in radians. */
const AHEAD=1.7,TAKE=.34,MOST=.085
const local=new Vector3(),turn=new Quaternion(),frame=new Quaternion(),axis=new Vector3()

/** The head of the player aboard a car on its springs. */
export class Head{
  private readonly balance:Neck
  private car?:Suspension
  /** What the neck has taken back by now, in radians, and when it last did. */
  private pitch=0;private roll=0;private time=0
  private readonly gaze=new Spring(3.2)
  constructor(posture:Posture){this.balance=new Neck(posture)}
  /** Nobody is aboard. */
  leave(){
    this.car?.loads.delete(this.balance)
    this.car=undefined
    this.balance.rest()
    this.pitch=this.roll=0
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
    // The body of a train sways below the driver, who takes only most of it along.
    const {aloof}=springs.car.spec,{up,right}=springs.car.bodies[body]
    eye.position.add(local.set(balance.right-aloof*right,balance.lift-aloof*up,-balance.forward).applyQuaternion(frame.copy(group.quaternion)))
    // Small turns add up, so one axis can hold all of them.
    const leant=PASSED*pitch,tipped=PASSED*(roll+rock),own=level?0:1
    const back=1-Math.exp((this.time-balance.time)/LEVEL)
    this.time=balance.time
    this.pitch+=(leant-this.pitch)*back
    this.roll+=(tipped-this.roll)*back
    axis.set(leant-this.pitch-own*pitch-balance.nod,(PASSED-1)*yaw,tipped-this.roll-own*(roll+rock)+balance.tip)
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
