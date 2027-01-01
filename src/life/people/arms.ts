import {Matrix4,Vector3} from 'three'

const UPPER=.31,FORE=.318
const from=new Vector3(),goal=new Vector3(),along=new Vector3(),pole=new Vector3(),elbow=new Vector3()
const x=new Vector3(),y=new Vector3(),z=new Vector3(),right=new Vector3()

function aim(out:Matrix4,a:Vector3,b:Vector3,size:number){
  y.subVectors(a,b).normalize()
  x.copy(right).addScaledVector(y,-right.dot(y))
  // An arm straight out to the side keeps its thumb forward.
  if(x.lengthSq()<.02)x.set(y.y,-y.x,0)
  x.normalize()
  z.crossVectors(x,y)
  return out.makeBasis(x,y,z).scale(pole.setScalar(size)).setPosition(a)
}

/**
 * Bend one arm so that the palm meets a point in metres in the person's own frame:
 * right, up, and forward along negative z. A point out of reach gets a straight arm.
 * Reach ends at the palm by default. Pass the forearm length to aim the wrist instead.
 * The elbow points down, and as far `out` and `back` as that.
 */
export function reachArm(base:Matrix4,torso:Matrix4,side:number,at:readonly [number,number,number],size:number,width:number,upper:Matrix4,fore:Matrix4,out=.6,back=.35,shoulder=.414,reach=FORE){
  const e=base.elements
  right.set(e[0],e[1],e[2]).normalize()
  from.set(side*.189/width,shoulder,0).applyMatrix4(torso)
  goal.set(at[0]/size,at[1]/size,at[2]/size).applyMatrix4(base)
  along.subVectors(goal,from)
  const a=UPPER*size,b=reach*size,d=Math.min(along.length(),(a+b)*.998)
  along.normalize()
  goal.copy(from).addScaledVector(along,d)
  pole.set(side*out,-1,back).transformDirection(base)
  pole.addScaledVector(along,-pole.dot(along)).normalize()
  const f=(a*a-b*b+d*d)/(2*d)
  elbow.copy(from).addScaledVector(along,f).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-f*f)))
  aim(upper,from,elbow,size)
  aim(fore,elbow,goal,size)
}

/** Anchor the elbow to a window sill. Solve for its forward reach
 * using the distance from the shoulder to the wall and the sill. */
export function restElbow(base:Matrix4,torso:Matrix4,side:number,joint:number,shoulder:number,size:number,gap:number,sill:number,upper:Matrix4,fore:Matrix4){
  const e=base.elements
  right.set(e[0],e[1],e[2]).normalize()
  from.set(side*joint,shoulder,0).applyMatrix4(torso)
  elbow.set(side*(gap-.031)/size,sill/size+.043,0).applyMatrix4(base)
  const reach=Math.sqrt(Math.max(0,(UPPER*size)**2-(elbow.x-from.x)**2-(elbow.y-from.y)**2))
  elbow.z=from.z-reach
  goal.set(-side*.55,.76,.32).transformDirection(base).add(elbow)
  aim(upper,from,elbow,size)
  aim(fore,elbow,goal,size)
}
