import type {Midnight} from '../../core/midnight.js'
import {createSkywatch,type Glance} from './skywatch.js'
import {initialLevel} from '../../render/levels.js'
import {smallCrowd} from './budget.js'
import {sofaShape} from './sofa.js'
import type {Gait,Shoe} from '../../core/gait.js'
import type {Matrix4} from 'three'
import type {Position} from '../../vehicles/saloon/index.js'
import type {Aid} from './aid.js'
import type {Sill} from '../walkers/pose.js'

interface MovingActor extends Position {id:number;speed:number;yaw:number}
export interface StreetPerson extends MovingActor {
  pose?:'sit'|'cycle'|'walk'|'stand'|'wait'
  /** At the controls in a tram cab seen from the street. */
  driving?:boolean
  cityBike?:'saddle'|'follow'|'pushing'
  steer?:number
  wheel?:number
  bank?:number
  hand?:number
  grip?:number
  sill?:Sill
  /** One stride across the two renderers, only while passing through a door. */
  passage?:{gait?:Gait;steps?:Clock}
  aboard?:boolean
  crossing?:boolean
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
  sunbath?:boolean
  /** Still in the sauna, in a towel. */
  towel?:boolean
  /** Light at night from the lamps of a hall or a platform roof, from 0 to 1. */
  lamps?:number
  /** A walking stick in the right hand, a pram to push, or a wheelchair to sit in with the pose `sit`. */
  aid?:Aid
  routine?:import('../walkers/routines.js').Routine
  dog?:import('./dog.js').Dog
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
  /** The same for something they have noticed, and how much of it shows over idle glances, from 0 to 1. */
  heed?:readonly [turn:number,nod:number,share:number,eyes?:number]
  /** The burst they have stopped to watch. */
  sky?:Glance
  /** One person draws the others’ attention to the light. */
  pointing?:boolean
  /** Whoever they walk with, and how much they talk to them just now, from 0 to 1. */
  mate?:Position
  talks?:number
  /** Shortly before they step off a kerb. */
  kerb?:boolean
  /** Reading a phone, standing or seated. */
  reads?:boolean
  /** A passenger who sometimes nods off in the seat. */
  drowsy?:boolean
  /** Where the tram that somebody waits for will come from. */
  watch?:Position
  /** Waiting under a roof or carrying the umbrella from there to the door. */
  covered?:boolean
  /** Signed lateral distance to the end panel beside a waiting shoulder, in metres. */
  shelter?:number
  /** How far the shoulders have followed an arriving tram, in radians to the left. */
  shoulders?:number
  /** One short step away from the platform edge, drawn inside the standing pose. */
  stepBack?:number
  /** The passenger in the other half of a double seat, and on which side. */
  beside?:{id:number;side:number}
  /** How far the arms have moved from hanging loose to `hands`, from 0 to 1. */
  reach?:number
  /** Forward bend at the hips in radians. */
  bow?:number
  /** The hips to the right and up from how the person would stand, in metres. */
  lean?:number
  rise?:number
  /** Nearest carriage window, left (-1) or right (+1) in the seated passenger’s frame. */
  windowSide?:number
  /** Metres to the inside of the wall from a window seat. */
  windowGap?:number
  /** Height of a ledge wide enough for an elbow, above the passenger’s floor. */
  windowLedge?:number
  /** Height of the seat in metres. */
  seat?:number
  /** Lowering onto a seat, from upright (0) to resting on the cushion (1). */
  settle?:number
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
export interface StreetVehicle extends MovingActor {plough?:boolean;snowed?:boolean;braking?:boolean;signal?:-1|0|1;pitch?:number;type?:string}
interface LifeFrame {
  midnight?:Midnight
  clock?:number
  sofa?:Position & {yaw:number}
  time:number
  season?:string
  rain?:boolean
  night?:number
  people?:readonly StreetPerson[]
  cars?:readonly StreetVehicle[]
  eye?:Position|null
  camera?:THREE.Camera
  /** Who cannot be in any picture of this frame. They keep their body, but not the pose of the moment. */
  unseen?:(person:StreetPerson)=>boolean
}

import * as THREE from 'three'
import {batches,seed,type Instance} from './kit.js'
import {word} from '../walkers/whims.js'
import {cleared} from './clear.js'
import type {Glide} from './glide.js'
import type {Shape} from '../../render/gpu/lit.js'
import {createPeople} from './crowd.js'
import {vehicles} from './vehicles.js'
import {odometer,type Clock} from './odometer.js'

export function createLife(glide?:Glide,light?:Shape) {
  const group=new THREE.Group()
  group.name='Street life'
  const pool=batches(group,glide,light,true)
  const origin=new THREE.Matrix4()
  let couch:Instance|undefined
  const people=createPeople(group,pool.part,glide,light)
  const pedestrians=group.children.slice(),car=vehicles(pool.part)
  const skywatch=createSkywatch()
  const steps=odometer(), wheels=odometer()
  const queue:StreetPerson[]=[],pairs=new Map<number,StreetPerson>()
  function waitingTogether(actors:readonly StreetPerson[],eye?:Position|null){
    queue.length=0
    pairs.clear()
    // A stop has one shared point to watch. Pair neighbours in a stable
    // order even when the camera moves past them and changes their rank.
    for(const p of actors)if(p.watch&&p.pose==='stand'&&!p.mate&&!p.aid&&!p.look&&!p.reads&&!p.hands&&!p.aboard&&
      (!eye||(p.x-eye.x)**2+(p.z-eye.z)**2<18**2))queue.push(p)
    queue.sort((a,b)=>a.id-b.id)
    for(let i=0;i<queue.length;i++){
      const a=queue[i]
      if(pairs.has(a.id))continue
      let neighbour:StreetPerson|undefined,near=1.55**2
      for(const b of queue){
        if(a===b||a.watch!==b.watch)continue
        const d=(a.x-b.x)**2+(a.z-b.z)**2
        if(d<near){neighbour=b;near=d}
      }
      if(neighbour&&!pairs.has(neighbour.id)&&seed(a.id+neighbour.id)%5===0){
        pairs.set(a.id,neighbour);pairs.set(neighbour.id,a)
      }
    }
  }
  return {
    group,pedestrians,
    footfalls:people.footfalls,feet:people.feet,
    update({time,clock=time,midnight,sofa,season='summer',rain=false,night=0,people:actors=[],cars=[],eye,camera,unseen}:LifeFrame) {
      pool.reset()
      if(sofa)(couch??=pool.part(1,sofaShape))(origin,undefined,sofa.x,sofa.y,sofa.z,0,sofa.yaw)
      people.begin(night,rain,time,camera)
      const detailed=initialLevel.deep&&!smallCrowd()
      const watching=skywatch.begin(detailed?midnight:undefined,clock)
      if(detailed)waitingTogether(actors,eye)
      for(const actor of actors)if(!cleared(actor.x,actor.y,actor.z)){
        const heed=watching&&actor.windowSide&&skywatch.windowLook(actor)
        const other=detailed&&actor.watch&&pairs.get(actor.id)
        let person=heed?{...actor,heed}:actor
        if(other){
          const speaker=word(Math.min(actor.id,other.id),time)
          person={...actor,mate:other,talks:Math.max(0,actor.id<other.id?speaker:-speaker)}
        }
        // The street counts from the start of the day and the saloon from
        // the start of the scene. People crossing between them need one clock.
        const now=actor.aboard?clock:time
        people.draw(glide?.place('person',person)??person,now,season,steps.advance(actor,now,actor.passage),eye,unseen?.(actor))
      }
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
  /** Where both shoes are in the world, for somebody who plants each step. It replaces the usual gait of the legs. */
  feet?:readonly [Shoe,Shoe]
  /** The hips up from how the person would stand, in metres. */
  hips?:number
  /** How far the body bows forward, as an angle, and leans to the right in metres: into a start and a turn, and back at a stop. */
  bow?:number
  lean?:number
}
