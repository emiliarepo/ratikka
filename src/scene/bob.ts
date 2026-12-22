import {clamp,mix} from '../core/route.js'
import {runSpeed,walkSpeed} from '../core/stride.js'

export interface BobOffset {
  y:number
  side:number
  pitch:number
  roll:number
  fov:number
}

const ZERO:BobOffset={y:0,side:0,pitch:0,roll:0,fov:0}
const damp=(a:number,b:number,k:number,dt:number)=>mix(a,b,1-Math.exp(-dt*k))

// Synthesizes stride-locked first-person head motion (vertical bounce, lateral
// weight shift, subtle roll/pitch cadence, strafe tilt, idle breath, and sprint
// FOV kick). Syncs phase frequency to Avatar in src/life/people/index.ts.
export class HeadBob {
  private phase=0
  private effort=0
  private run=0
  private lateral=0
  private breath=0
  private out:BobOffset={y:0,side:0,pitch:0,roll:0,fov:0}

  reset(){
    this.phase=this.effort=this.run=this.lateral=this.breath=0
    this.out.y=this.out.side=this.out.pitch=this.out.roll=this.out.fov=0
  }

  sample(dt:number,vx:number,vz:number,bearing:number,reduced:boolean,cut=false,scale=1,idle=true):BobOffset{
    if(reduced||cut){
      this.reset()
      return ZERO
    }
    const step=clamp(dt,0,.1)
    const speed=Math.hypot(vx,vz)
    const runTarget=clamp((speed-walkSpeed*.92)/(runSpeed-walkSpeed*.92),0,1)
    const effortTarget=clamp(speed/(walkSpeed*.72),0,1)

    // Project horizontal velocity onto camera right vector (cos(bearing), sin(bearing)).
    const rightVel=vx*Math.cos(bearing)+vz*Math.sin(bearing)
    const lateralTarget=clamp(rightVel/walkSpeed,-1,1)

    this.effort=damp(this.effort,effortTarget,speed>.05?11:8,step)
    this.run=damp(this.run,runTarget,runTarget>this.run?6:8,step)
    this.lateral=damp(this.lateral,lateralTarget,10,step)

    const freq=4.48-1.82*this.run
    this.phase=(this.phase+speed*step*freq)%(Math.PI*2048)
    this.breath=(this.breath+step*1.45)%(Math.PI*2048)

    const e=this.effort,r=this.run,p=this.phase
    // Double-frequency vertical bounce (peaks at mid-stance, dips at heel-strike).
    const strideY=-Math.cos(2*p)*e*(.036+.026*r)
    const idleY=idle?Math.sin(this.breath)*.0035*(1-e):0
    // Single-frequency lateral weight shift between left and right foot.
    const side=Math.sin(p)*e*(.018+.01*r)
    // Gentle horizon roll from weight shift plus subtle lean into strafing.
    const roll=(-Math.sin(p)*e*(.0075+.0055*r)-this.lateral*.016)
    // Subtle heel-strike nod slightly lagging the vertical trough.
    const pitch=-Math.cos(2*p+.35)*e*(.0055+.0055*r)
    // Gentle FOV widening while jogging/running for sense of speed.
    const fov=r*3.2

    this.out.y=(strideY+idleY)*scale
    this.out.side=side*scale
    this.out.pitch=pitch*scale
    this.out.roll=roll*scale
    this.out.fov=fov*scale
    return this.out
  }
}
