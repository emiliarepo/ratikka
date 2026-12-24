// Where a side road of the flow layer meets a street of the interacting controller.
export interface Lane {x:ArrayLike<number>;y:ArrayLike<number>;z:ArrayLike<number>;length:number}

/** How well one arc joins two lanes, 0 at best, or Infinity where nobody could drive it. */
export function joint(px:number,pz:number,ux:number,uz:number,qx:number,qz:number,vx:number,vz:number){
  const dx=qx-px,dz=qz-pz,d=Math.hypot(dx,dz),ahead=dx*ux+dz*uz
  if(d<5||d>32||ahead<3)return Infinity
  const angle=Math.atan2(ux*vz-uz*vx,ux*vx+uz*vz),chord=Math.atan2(ux*dz-uz*dx,ahead)
  // The chord of an arc lies halfway between the headings at its ends.
  const off=Math.abs(chord-angle/2)
  if(Math.abs(angle)>2.1||off>.3||d<10*Math.sin(Math.abs(angle)/2))return Infinity
  return off*10+d*.1
}
/** Points of a smooth turn between two places, a step of about a metre apart. */
export function arc(p:readonly number[],ux:number,uz:number,q:readonly number[],vx:number,vz:number){
  const d=Math.hypot(q[0]-p[0],q[2]-p[2]),n=Math.max(4,Math.ceil(d)),k=d*.37,out:[number,number,number][]=[]
  for(let i=0;i<=n;i++){
    const t=i/n,h=1-t,a=h*h*h,b=3*h*h*t,c=3*h*t*t,e=t*t*t
    out.push([a*p[0]+b*(p[0]+ux*k)+c*(q[0]-vx*k)+e*q[0],p[1]+(q[1]-p[1])*t,a*p[2]+b*(p[2]+uz*k)+c*(q[2]-vz*k)+e*q[2]])
  }
  return out
}
