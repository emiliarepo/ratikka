import * as THREE from 'three'
import {batches} from './kit.js'
import {pedestrians} from './people.js'
import {vehicles} from './vehicles.js'

// Preserve gait and wheel phase when speed changes. Drop entries as actors leave.
function odometer() {
  let previous=new Map(), current=new Map()
  return {
    advance({id,speed},time){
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

export function createLife() {
  const group=new THREE.Group()
  group.name='Street life'
  const pool=batches(group)
  const person=pedestrians(pool.part), car=vehicles(pool.part)
  const steps=odometer(), wheels=odometer()
  return {
    group,
    update({time,season='summer',night=0,people=[],cars=[],eye}) {
      pool.reset()
      for(const actor of people) person(actor,time,season,steps.advance(actor,time),eye)
      for(const actor of cars) car(actor,wheels.advance(actor,time),night)
      steps.finish()
      wheels.finish()
      pool.flush()
    },
    dispose:pool.dispose
  }
}
