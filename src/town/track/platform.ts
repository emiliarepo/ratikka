import {lerp3,type Point} from '../../render/mesh.js'

/** Metres from the edge of a platform to the middle of its track, with some to spare. */
const BESIDE=2.6
/** Both searches use the same open rectangle. Reject distant segments before
 * making a record, and measure each nearby segment only once per platform. */
function besidePlatform(points:readonly Point[],tracks:readonly (readonly Point[])[],margin:number){
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
  for(const p of points){
    x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0])
    z0=Math.min(z0,p[2]);z1=Math.max(z1,p[2])
  }
  x0-=margin;x1+=margin;z0-=margin;z1+=margin
  const near:{a:Point;dx:number;dz:number;length:number;continues:boolean}[]=[]
  for(const line of tracks)for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i]
    if(a[0]<=x0&&b[0]<=x0||a[0]>=x1&&b[0]>=x1||a[2]<=z0&&b[2]<=z0||a[2]>=z1&&b[2]>=z1)continue
    const dx=b[0]-a[0],dz=b[2]-a[2]
    near.push({a,dx,dz,length:Math.hypot(dx,dz),continues:i+1<line.length})
  }
  return near
}

/** The sides of a platform where no train passes, as the numbers of their first points.
 * Openings for stairs and lifts, the ends and the side towards a street need no warning line. */
export function plainSides(points:readonly Point[],tracks:readonly (readonly Point[])[],beside=BESIDE){
  const near=besidePlatform(points,tracks,beside),plain:number[]=[]
  sides:for(let i=0;i+1<points.length;i++){
    const p=points[i],q=points[i+1],x=(p[0]+q[0])/2,z=(p[2]+q[2])/2,l=Math.hypot(q[0]-p[0],q[2]-p[2])
    for(let j=0;j<near.length;j++){
      const {a,dx,dz,length:d}=near[j]
      if(!d||!l||Math.abs((q[0]-p[0])*dz-(q[2]-p[2])*dx)>.4*l*d)continue
      const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(d*d)))
      const u=a[0]+t*dx-x,v=a[2]+t*dz-z
      if(Math.abs(u)<beside&&Math.abs(v)<beside&&Math.hypot(u,v)<beside)continue sides
    }
    plain.push(i)
  }
  return plain
}

/** Metres from the middle of a track to a platform, as on the platforms that the map fits. */
const EDGE=1.8
/** Points of the fitted rim are at most this far apart. */
const STEP=5
/** Move the sides of a platform to the same distance from the tracks beside them. The ends and the heights stay. */
export function fitEdges(points:readonly Point[],tracks:readonly (readonly Point[])[]):Point[]{
  const near=besidePlatform(points,tracks,BESIDE)
  const fit=(p:Point):Point=>{
    let best=EDGE+1,to=p
    for(const {a,dx,dz,continues} of near){
      const t=((p[0]-a[0])*dx+(p[2]-a[2])*dz)/(dx*dx+dz*dz||1)
      // On the outside of a bend the nearest point can be the joint itself.
      // Only the incoming segment fits it. A loose end at a gap is no joint.
      if(t<0||t>1&&!continues)continue
      const u=Math.min(t,1),x=a[0]+u*dx,z=a[2]+u*dz
      if(Math.abs(p[0]-x)>=best||Math.abs(p[2]-z)>=best)continue
      const d=Math.hypot(p[0]-x,p[2]-z)
      if(d<best&&d>EDGE/2){best=d;to=[x+(p[0]-x)/d*EDGE,p[1],z+(p[2]-z)/d*EDGE]}
    }
    return to
  }
  const rim=points.slice(1).flatMap((b,i)=>{
    const a=points[i],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/STEP))
    return Array.from({length:n},(_,k)=>fit(lerp3(a,b,k/n)))
  })
  return [...rim,rim[0]]
}
