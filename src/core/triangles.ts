export interface Mesh {faces:[material:number,source:string,vertices:number[]][]}
interface Face {
  x:number; y:number; z:number; ux:number; uz:number; vx:number; vz:number
  dy:number; ey:number; id:number; source:string
}

// Static eight-metre buckets for layered surfaces. Rendering and collisions
// consume the same triangle buffers, including sidewalk, ramp and pier levels.
const cell=(x:number,z:number)=>Math.floor(x/8)+65536*Math.floor(z/8)
export function indexMesh(d:Mesh){
  const grid=new Map<number,Face[]>()
  for(const [id,source,q] of d.faces)for(let i=0;i<q.length;i+=9){
    const x=q[i],y=q[i+1],z=q[i+2]
    const ax=q[i+3]-x,az=q[i+5]-z,bx=q[i+6]-x,bz=q[i+8]-z
    const det=ax*bz-az*bx
    if(Math.abs(det)<1e-8)continue
    const face={x,y,z,ux:bz/det,uz:-bx/det,vx:-az/det,vz:ax/det,
                dy:q[i+4]-y,ey:q[i+7]-y,id,source}
    const x0=Math.floor(Math.min(x,q[i+3],q[i+6])/8),x1=Math.floor(Math.max(x,q[i+3],q[i+6])/8)
    const z0=Math.floor(Math.min(z,q[i+5],q[i+8])/8),z1=Math.floor(Math.max(z,q[i+5],q[i+8])/8)
    for(let b=z0;b<=z1;b++)for(let a=x0;a<=x1;a++){
      const address=a+65536*b
      const bucket=grid.get(address)
      if(bucket)bucket.push(face)
      else grid.set(address,[face])
    }
  }
  return (x:number,z:number,near=NaN)=>{
    const entries=grid.get(cell(x,z))
    let chosen=null,miss=Infinity
    if(entries)for(const f of entries){
      const dx=x-f.x,dz=z-f.z
      const u=dx*f.ux+dz*f.uz,v=dx*f.vx+dz*f.vz
      if(u<-.00001||v<-.00001||u+v>1.00001)continue
      const y=f.y+f.dy*u+f.ey*v,error=Number.isFinite(near)?Math.abs(y-near):-y
      if(error<miss){
        chosen={y,material:f.id,featureId:f.source}
        miss=error
      }
    }
    return chosen
  }
}

/** A plan has pairs [x,z]. A floor in the city has triples [x,y,z]. */
export function contains(x:number,z:number,ring:readonly (readonly number[])[],south:1|2=1){
  let inside=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const a=ring[i][0],b=ring[i][south],c=ring[j][0],d=ring[j][south]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
  }
  return inside
}

/** Height along a straight section of a walk, clamped to its ends. */
export function projectedY(p:readonly number[],q:readonly number[],x:number,z:number){
  const u=q[0]-p[0],v=q[2]-p[2],f=Math.max(0,Math.min(1,((x-p[0])*u+(z-p[2])*v)/(u*u+v*v)))
  return p[1]+f*(q[1]-p[1])
}
