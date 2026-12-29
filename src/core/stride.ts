export const walkSpeed=1.45,runSpeed=5.6
/** The fastest walk. Whoever is faster runs. */
export const briskSpeed=2.2

export interface Horizontal {
  x: number
  z: number
}

export interface Walker extends Horizontal {
  bearing: number
}

export interface WalkInput {
  turn?: number
  forward?: number
  right?: number
  run?: boolean
}

export interface WalkGround<P extends Walker> {
  move(p:P,dx:number,dz:number,slide?:boolean): boolean
}

// Integrate keyboard steering and travel on the same simulation clock.
// Mouse deltas already represent angles and never pass through this filter.
export function stepWalker<P extends Walker>(p:P,velocity:Horizontal,input:WalkInput,dt:number,ground:WalkGround<P>){
  const turn=(input.turn||0)*dt
  const heading=p.bearing+turn*.5
  p.bearing+=turn
  const u=input.forward||0,v=input.right||0
  const mag=(input.run?runSpeed:walkSpeed)/Math.max(1,Math.hypot(u,v))
  const sin=Math.sin(heading),cos=Math.cos(heading)
  const vx=(sin*u+cos*v)*mag,vz=(-cos*u+sin*v)*mag
  // Brake more firmly across a reversal than on a normal start.
  const opposing=vx*velocity.x+vz*velocity.z<0
  // The last part of a stop goes at a steady rate, so that nobody creeps to a halt.
  const [response,steady]=!u&&!v?[20,4]:[opposing?38:18,0]
  const ex=velocity.x-vx,ez=velocity.z-vz,off=Math.hypot(ex,ez),rest=steady/response
  const left=off?Math.max(0,(off+rest)*Math.exp(-dt*response)-rest)/off:0
  velocity.x=vx+ex*left
  velocity.z=vz+ez*left
  if(Math.abs(velocity.x)+Math.abs(velocity.z)<.003){velocity.x=velocity.z=0;return 0}
  const x=velocity.x*dt,z=velocity.z*dt
  const x0=p.x,z0=p.z
  if(!ground.move(p,x,z,true)){
    if(!ground.move(p,x,0))velocity.x=0
    if(!ground.move(p,0,z))velocity.z=0
  }
  return Math.hypot(p.x-x0,p.z-z0)
}
