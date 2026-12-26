import type {Building} from '../../ground/spatial.js'

// What stands on a surveyed roof: chimneys along the ridge, a snow rail above the eaves and dormers in the steep lower
// slope. The survey has the slopes themselves, but it leaves everything small out. Metres from the middle of the tile.

interface Point {x:number;y:number;z:number}
/** A place on the roof, with the way along it. The slope falls to the right of that, towards (-dz,dx). */
export interface Spot extends Point {dx:number;dz:number;width:number}
export interface Dormer extends Spot {/** Metres from the front back into the slope. */depth:number}
export interface Eave extends Spot {slope:number;run:number}
export interface RoofPlan {chimneys:Spot[];rails:Eave[];dormers:Dormer[]}
interface Face {points:readonly [Point,Point,Point];nx:number;ny:number;nz:number}

/** Metres. The front of a dormer, and how far apart they stand. */
export const DORMER={width:1.3,height:1.55,foot:.45,gap:3.3}

function hash(v:number){
  v=Math.imul(v^v>>>16,0x7feb352d)
  v=Math.imul(v^v>>>15,0x846ca68b)
  return (v^v>>>16)>>>0
}

function faces(tri:Building['tri']){
  const out:Face[]=[]
  for(let q=0;q<tri.length;q+=9){
    const point=(o:number):Point=>({x:tri[o]*.01,y:tri[o+1]*.01,z:tri[o+2]*.01})
    const a=point(q),b=point(q+3),c=point(q+6)
    const ux=b.x-a.x,uy=b.y-a.y,uz=b.z-a.z,vx=c.x-a.x,vy=c.y-a.y,vz=c.z-a.z
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,l=Math.hypot(nx,ny,nz)
    if(l>.1&&ny/l>.29)out.push({points:[a,b,c],nx:nx/l,ny:ny/l,nz:nz/l})
  }
  return out
}

/** Whether a point on the plan lies on a face. */
function holds({points}:Face,x:number,z:number){
  let sign=0
  for(let i=0;i<3;i++){
    const a=points[i],b=points[(i+1)%3],s=(b.x-a.x)*(z-a.z)-(b.z-a.z)*(x-a.x)
    if(Math.abs(s)<1e-6)continue
    if(sign*s<0)return false
    sign=s
  }
  return true
}
const heightOn=({points:[a],nx,ny,nz}:Face,x:number,z:number)=>a.y-((x-a.x)*nx+(z-a.z)*nz)/ny

export function roofPlan(b:Pick<Building,'tri'> & {base:number;seed:number}):RoofPlan{
  const roof=faces(b.tri),plan:RoofPlan={chimneys:[],rails:[],dormers:[]}
  const height=(x:number,z:number)=>{
    let top=-Infinity
    for(const f of roof)if(holds(f,x,z))top=Math.max(top,heightOn(f,x,z))
    return top
  }
  for(const f of roof){
    if(f.ny>.985)continue
    for(let i=0;i<3;i++){
      const a=f.points[i],c=f.points[(i+1)%3],third=f.points[(i+2)%3],w=Math.hypot(c.x-a.x,c.z-a.z)
      if(w<2.5||Math.abs(c.y-a.y)>w*.03)continue
      let dx=(c.x-a.x)/w,dz=(c.z-a.z)/w
      // The slope falls towards (-dz,dx).
      if(-dz*f.nx+dx*f.nz<0){dx=-dx;dz=-dz}
      const at=(t:number,out:number):Point=>({x:a.x+(c.x-a.x)*t-dz*out,y:a.y+(c.y-a.y)*t,z:a.z+(c.z-a.z)*t+dx*out})
      const here=(a.y+c.y)/2,slope=Math.hypot(f.nx,f.nz)/f.ny
      if(third.y<here-.3){
        if(f.ny>.5)ridge(at,here,slope,w,dx,dz)
      }else if(third.y>here+.3&&here>b.base+4.5&&slope>.12)eave(at,here,slope,w,dx,dz)
    }
  }
  dormers()
  return plan

  function ridge(at:(t:number,out:number)=>Point,y:number,slope:number,w:number,dx:number,dz:number){
    if(w<4)return
    const n=Math.max(1,Math.round(w/13))
    for(let k=0;k<n;k++){
      const roll=hash(b.seed+k*31+Math.round(w*7)),t=(k+.3+roll%41*.01)/n,p=at(t,0)
      const down=at(t,1),back=at(t,-1)
      // Both sides fall away, and no other chimney stands near.
      if(height(back.x,back.z)>y-.1||height(down.x,down.z)>y-.05)continue
      if(plan.chimneys.some(c=>Math.hypot(c.x-p.x,c.z-p.z)<7))continue
      const out=(roll%5-2)*.22,q=at(t,out)
      plan.chimneys.push({x:q.x,y:p.y-Math.abs(out)*slope,z:q.z,dx,dz,width:1.05+roll%7*.16})
    }
  }

  function eave(at:(t:number,out:number)=>Point,y:number,slope:number,w:number,dx:number,dz:number){
    const mid=at(.5,.5)
    if(height(mid.x,mid.z)>y-1.2)return
    const p=at(.5,-.45),up=height(p.x,p.z),want=y+slope*.45
    if(Math.abs(up-want)>.12)return
    // Follow the surveyed roof until the ridge, a dormer or a change
    // of pitch. Check both stiles of a service ladder.
    let run=0
    if(w>6&&slope>.3&&slope<1.2)for(let i=1;i<=24;i++){
      const d=i*.33
      if(![-.26,.26].every(side=>{
        const q=at(.5+side/w,-.45-d)
        return Math.abs(height(q.x,q.z)-up-slope*d)<.09
      }))break
      run=d
    }
    plan.rails.push({x:p.x,y:up,z:p.z,dx,dz,width:w-.3,slope,run})
  }

  function dormers(){
    const steep=roof.filter(f=>f.ny<.75),walls=new Map<string,Face[]>()
    for(const f of steep){
      const theta=Math.round(Math.atan2(f.nx,f.nz)*40),a=f.points[0],s=Math.hypot(f.nx,f.nz)
      // The same slope: one bearing, and one distance where it would reach the level of the floor.
      const run=(a.x*f.nx+a.z*f.nz)/s+(a.y-b.base)*f.ny/s
      const key=theta+'|'+Math.round(run/.5)
      const known=walls.get(key)??walls.get(theta+'|'+(Math.round(run/.5)+1))??walls.get(theta+'|'+(Math.round(run/.5)-1))
      if(known)known.push(f)
      else walls.set(key,[f])
    }
    for(const wall of walls.values()){
      const f=wall[0],s=Math.hypot(f.nx,f.nz),ox=f.nx/s,oz=f.nz/s,dx=oz,dz=-ox,cot=f.ny/s
      let lo=Infinity,hi=-Infinity,low=Infinity,top=-Infinity
      for(const {points} of wall)for(const p of points){
        const u=p.x*dx+p.z*dz
        lo=Math.min(lo,u);hi=Math.max(hi,u);low=Math.min(low,p.y);top=Math.max(top,p.y)
      }
      if(top-low<DORMER.foot+DORMER.height+.1||hi-lo<3||low<b.base+5)continue
      const n=Math.max(1,Math.floor((hi-lo-.6)/DORMER.gap)),a=f.points[0],y=low+DORMER.foot
      // Metres out from the first corner of the face to the height `h` on it.
      const spot=(u:number,h:number):Point=>{
        const along=u-(a.x*dx+a.z*dz),out=(a.y-h)*cot
        return {x:a.x+dx*along+ox*out,y:h,z:a.z+dz*along+oz*out}
      }
      for(let k=0;k<n;k++){
        const u=(lo+hi)/2+(k-(n-1)/2)*(hi-lo)/n
        const on=[-1,1].every(side=>[y,y+DORMER.height].every(h=>{
          const p=spot(u+side*(DORMER.width/2+.12),h)
          return wall.some(g=>holds(g,p.x,p.z)&&Math.abs(heightOn(g,p.x,p.z)-h)<.25)
        }))
        if(!on)continue
        const p=spot(u,y),front={x:p.x+ox*1.2,z:p.z+oz*1.2}
        // The survey sometimes has a wing or a tower right in front.
        if(height(front.x,front.z)>y+.3)continue
        plan.dormers.push({...p,dx,dz,width:DORMER.width,depth:DORMER.height*cot+.2})
      }
    }
  }
}
