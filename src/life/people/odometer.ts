export interface Clock {time:number;distance:number}

/** Metres walked or rolled. It keeps the phase of a step or a wheel when the speed changes, and forgets those who leave. */
export function odometer() {
  let previous=new Map<number,Clock>(), current=new Map<number,Clock>()
  return {
    advance({id,speed}:{id:number;speed:number},time:number,passage?:{steps?:Clock}){
      let state=passage?.steps??previous.get(id)
      if(!state) state={time,distance:time*speed}
      const dt=time-state.time
      state.distance=dt>=0&&dt<1 ? state.distance+speed*dt : time*speed
      state.time=time
      if(passage)passage.steps=state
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
