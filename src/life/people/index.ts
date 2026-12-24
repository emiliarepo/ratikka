import {clamp} from '../../core/route.js'
import {walkSpeed,runSpeed,type Walker} from '../../core/stride.js'
import type {Matrix4} from 'three'
import type {Position} from '../../vehicles/saloon/index.js'
import type {Aid} from './aid.js'
import type {Sill} from '../walkers/pose.js'

interface Clock {time:number;distance:number}
interface MovingActor extends Position {id:number;speed:number;yaw:number}
export interface StreetPerson extends MovingActor {
  pose?:'sit'|'cycle'|'walk'|'stand'|'wait'
  hand?:number
  grip?:number
  sill?:Sill
  aboard?:boolean
  /** How far somebody who has just come into view has taken shape, from 0 to 1. */
  fade?:number
  footing?:Footing
  /** A ticket inspector's plain dark clothes and hi-vis vest. */
  officer?:boolean
  /** Holding a card reader. */
  checking?:boolean
  /** A penalty fare stuck to the forehead. */
  fined?:boolean
  /** Straight from the sauna in a bathrobe, a towel and slippers. */
  robe?:boolean
  /** Still in the sauna, in a towel. */
  towel?:boolean
  /** Light at night from the lamps of a hall or a platform roof, from 0 to 1. */
  lamps?:number
  /** A walking stick in the right hand, a pram to push, or a wheelchair to sit in with the pose `sit`. */
  aid?:Aid
  /** How steeply the ground rises under the pram ahead, as an angle. */
  climb?:number
  /** Where the pram is, in the frame of its owner, when they do not walk straight behind it. */
  hold?:{readonly x:number;readonly y:number;readonly z:number;readonly yaw:number}
  /** On the head, in place of a hat. Helmets take the colour of `dress.cap`. */
  wears?:'cap'|'headphones'|'helmet'|'hardhat'|'nothing'
  /** Draws something else on the head, in its own frame. Goes with `wears`. */
  worn?:(head:Matrix4,size:number)=>void
  /** An age that a scene needs. Without it anybody can come. */
  stage?:'child'|'old'
  /** Where the palms go, in metres in the person's own frame: right, up and back. */
  hands?:{readonly left?:Spot;readonly right?:Spot}
  /** Head turn to the left and nod up, in radians, in place of idle glances. */
  look?:readonly [turn:number,nod:number]
  /** How far the arms have moved from hanging loose to `hands`, from 0 to 1. */
  reach?:number
  /** Forward bend at the hips in radians. */
  bow?:number
  /** The hips to the right and up from how the person would stand, in metres. */
  lean?:number
  rise?:number
  /** Height of the seat in metres. */
  seat?:number
  /** Somebody grown up of this height, as a share of 1.76 m, for scenes with things at a fixed height. */
  tall?:number
  /** Colours that a scene asks for. */
  dress?:Dress
  /** How far the mouth is open, in metres. */
  singing?:number
}
export interface Dress {
  top?:number;bottom?:number;scarf?:number;cap?:number
  /** The sash of a gown, or the shirt under a jacket. */
  second?:number
  /** Paint on the face. */
  paint?:number
  kind?:'work'|'jersey'|'backpack'|'gown'|'formal'|'overall'|'kit'|'vest'
}
export type Spot=readonly [x:number,y:number,z:number]
export interface Passenger extends StreetPerson {pose:'sit'}
export interface StreetVehicle extends MovingActor {plough?:boolean;snowed?:boolean;braking?:boolean;pitch?:number;type?:string}
interface LifeFrame {
  time:number
  season?:string
  night?:number
  people?:readonly StreetPerson[]
  cars?:readonly StreetVehicle[]
  eye?:Position|null
  /** Who cannot be in any picture of this frame. They keep their body, but not the pose of the moment. */
  unseen?:(person:StreetPerson)=>boolean
}

import * as THREE from 'three'
import {batches} from './kit.js'
import {cleared} from './clear.js'
import type {Glide} from './glide.js'
import type {Shape} from '../../render/gpu/lit.js'
import {createPeople} from './crowd.js'
import {vehicles} from './vehicles.js'

// Preserve gait and wheel phase when speed changes. Drop entries as actors leave.
function odometer() {
  let previous=new Map<number,Clock>(), current=new Map<number,Clock>()
  return {
    advance({id,speed}:MovingActor,time:number){
      let state=previous.get(id)
      if(!state) state={time,distance:time*speed}
      const dt=time-state.time
      state.distance=dt>=0&&dt<1 ? state.distance+speed*dt : time*speed
      state.time=time
      current.set(id,state)
      return state.distance
    },
    finish(){
      previous.clear()
      const swap=previous
      previous=current
      current=swap
    }
  }
}

export function createLife(glide?:Glide,light?:Shape) {
  const group=new THREE.Group()
  group.name='Street life'
  const pool=batches(group,glide,light,true)
  const people=createPeople(group,pool.part,glide,light), car=vehicles(pool.part)
  const steps=odometer(), wheels=odometer()
  return {
    group,
    update({time,season='summer',night=0,people:actors=[],cars=[],eye,unseen}:LifeFrame) {
      pool.reset()
      people.begin(night)
      for(const actor of actors) if(!cleared(actor.x,actor.y,actor.z)) people.draw(glide?.place('person',actor)??actor,time,season,steps.advance(actor,time),eye,unseen?.(actor))
      for(const actor of cars) car(glide?.place('car',actor)??actor,wheels.advance(actor,time),night,time)
      steps.finish()
      wheels.finish()
      people.finish()
      pool.flush()
    },
    /** The second half of a step, in the frame after an update. */
    step(){
      pool.step()
      people.step()
    },
    setShadows(on:boolean){
      pool.setShadows(on)
      people.setShadows(on)
    },
    /** Light from lamps close by, from 0 to 1, for people in a lit room. */
    setLamps(level:number){
      pool.materials.cloth.emissive.setScalar(level)
      people.material.emissive.setScalar(level)
    },
    dispose(){
      people.dispose()
      pool.dispose()
    }
  }
}

export interface Footing {
  phase?:number
  effort:number
  run?:number
  /** The floor under each shoe. Without it the floor is flat. */
  rise?:(x:number,z:number)=>number
}

// Sample after wall sliding and tram clearance. The camera keeps its own aim.
export class Avatar {
  private subject?:Walker
  private x=0
  private z=0
  private yaw=0
  private phase=0
  private effort=0
  private run=0
  private y=0
  private feet=[0,0]

  constructor(private ground:{surface(x:number,z:number,y:number):{blocked:boolean,y:number}}){}

  sample(p:Walker&Position,dt:number){
    const dx=p.x-this.x,dz=p.z-this.z
    const distance=Math.hypot(dx,dz)
    const fresh=this.subject!==p||!(dt>=0&&dt<=.4)||distance>Math.max(8,runSpeed*1.6)*dt+.01
    if(fresh){
      this.subject=p
      this.yaw=-p.bearing
      this.y=p.y
      this.phase=this.effort=this.run=0
    }else if(dt>0){
      const speed=distance/dt
      const run=Math.min(1,Math.max(0,(speed-walkSpeed)/(runSpeed-walkSpeed)))
      this.phase+=distance*(4.48-1.82*run)
      this.effort+=(Math.min(1,speed/1.45)-this.effort)*-Math.expm1(-14*dt)
      this.run+=(run-this.run)*-Math.expm1(-12*dt)
      this.y+=(p.y-this.y)*-Math.expm1(-15*dt)
      if(speed>.025){
        const delta=Math.atan2(-dx,-dz)-this.yaw
        this.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*-Math.expm1(-12*dt)
      }
    }
    this.x=p.x
    this.z=p.z
    const yaw=this.yaw,y=this.y,c=Math.cos(yaw),s=Math.sin(yaw)
    // A shoe climbs or drops to the next tread at a walking pace, not at once.
    const last=[...this.feet],most=Math.max(2*dt,distance)
    const rise=(x:number,z:number)=>{
      const q=this.ground.surface(p.x+c*x+s*z,p.z-s*x+c*z,p.y)
      const floor=!q.blocked&&Math.abs(q.y-p.y)<=.23?q.y:p.y,side=x<0?0:1
      const step=floor-last[side]
      this.feet[side]=fresh||Math.abs(step)>.5?floor:last[side]+clamp(step,-most,most)
      return this.feet[side]-y
    }
    return {yaw,y,footing:{phase:this.phase,effort:this.effort,run:this.run,rise}}
  }
}
