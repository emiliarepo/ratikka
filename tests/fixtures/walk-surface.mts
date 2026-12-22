import {stepWalker,type Horizontal,type WalkInput} from '../../web/core/stride.js'
import {advanceWalkSupport,stationStep,type StationContact,type WalkPose} from '../../web/stations/parts/access/walk-surface.js'

/** Walk on a station's own floors and walls, without a journey. */
export class StationWalkSurface {
  constructor(readonly contact:StationContact,readonly velocity:Horizontal){}
  move(p:WalkPose,dx:number,dz:number){
    const to=stationStep(this.contact,p,p.x+dx,p.z+dz)
    if(!to)return false
    ;[p.x,p.y,p.z]=to
    return true
  }
  step(p:WalkPose,input:WalkInput,dt:number){
    const drift=advanceWalkSupport(this.contact,p,dt)
    if(drift)this.move(p,drift.x*dt,drift.z*dt)
    return stepWalker(p,this.velocity,input,dt,this)
  }
}
