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
  p.bearing+=(input.turn||0)*dt
  const u=input.forward||0,v=input.right||0
  const mag=(input.run?4.67:1.76)/Math.max(1,Math.hypot(u,v))
  const sin=Math.sin(p.bearing),cos=Math.cos(p.bearing)
  const vx=(sin*u+cos*v)*mag,vz=(-cos*u+sin*v)*mag
  const r=-Math.expm1(-dt*(u||v?18:26))
  velocity.x+=(vx-velocity.x)*r
  velocity.z+=(vz-velocity.z)*r
  if(Math.abs(velocity.x)+Math.abs(velocity.z)<.003){velocity.x=velocity.z=0;return 0}
  const x=velocity.x*dt,z=velocity.z*dt
  const x0=p.x,z0=p.z
  if(!ground.move(p,x,z,true)){
    if(!ground.move(p,x,0))velocity.x=0
    if(!ground.move(p,0,z))velocity.z=0
  }
  return Math.hypot(p.x-x0,p.z-z0)
}
