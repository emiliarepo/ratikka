import type {Point} from '../../render/mesh.js'

/** A floor beside a walk, or its height there. */
export type Floor=(x:number,z:number,y:number)=>boolean
/** One strip of a walk or of stairs. */
export interface Strip {points:readonly Point[],width:number}

/** Leave the full 1.3 m lift opening between walkers' shoulders and the two inset rails. */
export const liftLandingWidth=2

/** Metres between two looks over the edge, how far over it, and the highest kerb between two floors. */
const STEP=.1,OUT=.2,KERB=.5
/** Shorter gaps between floors need no railing. */
const SHORT=.4

/** Whether a strip carries people at a place. */
export function carries({points:[a,...rest],width}:Strip):Floor{
  let from=a
  const runs=rest.map(to=>{const run=[from,to] as const;from=to;return run})
  return (x,z,y)=>runs.some(([a,b])=>{
    const dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz),s=((x-a[0])*dx+(z-a[2])*dz)/l,r=((z-a[2])*dx-(x-a[0])*dz)/l
    return s>=-.12&&s<=l+.12&&Math.abs(r)<=width/2+.01&&Math.abs(a[1]+(b[1]-a[1])*Math.max(0,Math.min(1,s/l))-y)<KERB
  })
}

/** The parts of both sides of a walk where no other floor joins it, and of its ends with `round`. Railings stand there. */
export function openSides({points,width}:Strip,floor:Floor,round=false):[Point,Point][]{
  if(round){
    // The ends are the sides of a walk across it.
    const [a,b]=points,l=Math.hypot(b[0]-a[0],b[2]-a[2]),u=(b[0]-a[0])/l,v=(b[2]-a[2])/l
    const across=(e:number):Point=>[(a[0]+b[0])/2-v*e*width/2,a[1],(a[2]+b[2])/2+u*e*width/2]
    return [...openSides({points,width},floor),...openSides({points:[across(-1),across(1)],width:l},floor)]
  }
  const found:[Point,Point][]=[]
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz),n=Math.max(1,Math.round(l/STEP))
    for(const side of [-1,1]){
      const at=(k:number,r:number):Point=>[a[0]+dx*k/n-side*dz/l*r,a[1]+(b[1]-a[1])*k/n,a[2]+dz*k/n+side*dx/l*r]
      const joined=(k:number)=>{const [x,y,z]=at(k+.5,width/2+OUT);return floor(x,z,y)}
      for(let k=0;k<n;k++){
        if(joined(k))continue
        const from=k
        while(k<n&&!joined(k))k++
        if((k-from)*l/n>=SHORT)found.push([at(from,width/2-.05),at(k,width/2-.05)])
      }
    }
  }
  return found
}
