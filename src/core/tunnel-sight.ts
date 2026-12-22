export interface Eye {x:number;y:number;z:number}

/** How far from a mouth or a hall the tunnel behind it may still be in view. */
export const MOUTH=300,HALL=40
/** A camera beside a train stays this close to the track, under the lining. */
const SIDE=9,ABOVE=9

/** Whether the eye is in, or right beside, the stretch of tunnel between two points of its track. */
export function inBore(eye:Eye,a:Eye,b:Eye){
  const dx=b.x-a.x,dz=b.z-a.z,l2=dx*dx+dz*dz||1
  const t=Math.min(1,Math.max(0,((eye.x-a.x)*dx+(eye.z-a.z)*dz)/l2)),h=eye.y-a.y-t*(b.y-a.y)
  return h>-2&&h<ABOVE&&Math.hypot(a.x+t*dx-eye.x,a.z+t*dz-eye.z)<SIDE
}

/** An open end of a tunnel, and a point of the track further in. */
export interface Mouth {at:Eye;inner:Eye}

/** Whether the open end can be in view. An eye in the rock behind it only sees the lining's outside. */
export function facesMouth(eye:Eye,{at,inner}:Mouth,buried:boolean){
  const x=eye.x-at.x,z=eye.z-at.z,away=Math.hypot(x,z)
  return away<MOUTH&&(!buried||away<HALL||x*(inner.x-at.x)+z*(inner.z-at.z)<0)
}

type Path=readonly (readonly [number,number,number])[]
export const eyeAt=([x,y,z]:Path[number]):Eye=>({x,y,z})

/** Where an eye can see into tunnels under the ground, given as track points a few metres apart. */
export function tunnelSight(bores:readonly Path[],mouths:readonly Mouth[],halls:readonly Path[]){
  const near=(path:Path,{x,z}:Pick<Eye,'x'|'z'>,reach:number)=>path.some(p=>Math.hypot(p[0]-x,p[2]-z)<reach)
  return {
    open(eye:Eye,buried:boolean){
      if(mouths.some(m=>facesMouth(eye,m,buried)))return true
      return buried&&(halls.some(h=>near(h,eye,HALL+14))||bores.some(path=>path.some((p,i)=>
        i>0&&Math.abs(p[0]-eye.x)<30&&Math.abs(p[2]-eye.z)<30&&inBore(eye,eyeAt(path[i-1]),eyeAt(p)))))
    },
    /** Whether a point of the track is under a tunnel or hall roof. */
    within(at:Pick<Eye,'x'|'z'>){return [...bores,...halls].some(path=>near(path,at,14))}
  }
}
