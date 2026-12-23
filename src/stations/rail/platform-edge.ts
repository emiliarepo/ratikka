import {lerp3,type Batch,type Point} from '../../render/mesh.js'

/** The sides of a platform where trains stop. */
export type Side='north'|'south'|'both'
/** From the edge inwards, in metres: white blocks, a dark band, the yellow line and the guide strip. */
const bands=[[0,.8,0xdedad0],[.8,1.15,0x55575a],[1.15,1.27,0xe0ab38],[2.05,2.35,0x8d8f90]] as const
/** Above the paving, so that the bands do not flicker. */
const LIFT=.012
/** Longer pieces than this would sink into a crease of the paving. */
const PIECE=1

/** Paint the bands of the new platforms along the track. `points` go round the platform and end where they begin. */
export function edgeBands(points:readonly Point[],side:Side,height:(x:number,z:number)=>number|undefined,m:Batch){
  let area=0
  for(let i=1;i<points.length;i++)area+=points[i-1][0]*points[i][2]-points[i][0]*points[i-1][2]
  const turn=Math.sign(area)
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz)
    // Out of the platform. The ends of a platform look east and west.
    const u=turn*dz/l,v=-turn*dx/l
    if(l<1.5||Math.abs(v)<.8||side!=='both'&&(side==='north')!==(v<0))continue
    const n=Math.ceil(l/PIECE),at=(i:number,d:number):Point=>{
      const [x,y,z]=lerp3(a,b,i/n),e=x-d*u,s=z-d*v
      return [e,(height(e,s)??y)+LIFT,s]
    }
    for(let i=0;i<n;i++)for(const [near,far,colour] of bands)m.quad(at(i,near),at(i+1,near),at(i+1,far),at(i,far),colour)
  }
}

/** Metres from the edge of a platform to the middle of its track, with some to spare. */
const BESIDE=2.6
/** The sides of a platform where no train passes, as the numbers of their first points.
 * Openings for stairs and lifts, the ends and the side towards a street need no warning line. */
export function plainSides(points:readonly Point[],tracks:readonly (readonly Point[])[]){
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[2]),[x0,x1,z0,z1]=[Math.min(...xs)-BESIDE,Math.max(...xs)+BESIDE,Math.min(...zs)-BESIDE,Math.max(...zs)+BESIDE]
  const near:(readonly [Point,Point])[]=[]
  for(const line of tracks)for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i]
    if(Math.max(a[0],b[0])>x0&&Math.min(a[0],b[0])<x1&&Math.max(a[2],b[2])>z0&&Math.min(a[2],b[2])<z1)near.push([a,b])
  }
  return points.slice(1).flatMap((q,i)=>{
    const p=points[i],x=(p[0]+q[0])/2,z=(p[2]+q[2])/2,l=Math.hypot(q[0]-p[0],q[2]-p[2])
    return near.some(([a,b])=>{
      const dx=b[0]-a[0],dz=b[2]-a[2],d=Math.hypot(dx,dz)
      if(!d||!l||Math.abs((q[0]-p[0])*dz-(q[2]-p[2])*dx)>.4*l*d)return false
      const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(d*d)))
      return Math.hypot(a[0]+t*dx-x,a[2]+t*dz-z)<BESIDE
    })?[]:[i]
  })
}

const POST=2.5,HIGH=1.25,black=0x1f2326
/** A black mesh fence between two tracks. */
export function trackFence([a,b]:readonly [Point,Point],m:Batch,glass:Batch){
  const n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[2]-a[2])/POST)),up=([x,y,z]:Point,h:number):Point=>[x,y+h,z]
  for(let i=0;i<=n;i++){
    const p=lerp3(a,b,i/n)
    m.beam(up(p,-.3),up(p,HIGH),.06,.06,black)
  }
  for(const h of [.15,HIGH-.05])m.beam(up(a,h),up(b,h),.04,.05,black)
  glass.quad(up(a,.15),up(b,.15),up(b,HIGH-.05),up(a,HIGH-.05),0x11151a)
}
