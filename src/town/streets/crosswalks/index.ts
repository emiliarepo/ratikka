import {list,numbers,record} from '../../../core/rc.js'
import type {Batch} from '../../../render/mesh.js'

type PaintPoint=readonly [x:number,z:number,diagonal:number]
type PaintTile={x:number,z:number,h:ArrayLike<number>}
type PaintBatch=Pick<Batch,'p'|'i'|'vertex'>

// The compiler clips paint to pavement and cells. Split each convex piece
// on the actual terrain triangles (including the 2 m middle-distance mesh).
function drape(poly:readonly PaintPoint[],plane:number,step:number,tile:PaintTile,batch:PaintBatch){
  for(;plane<3;plane++){
    let lo=Infinity,hi=-Infinity
    for(const v of poly){
      lo=Math.min(lo,v[plane])
      hi=Math.max(hi,v[plane])
    }
    const cut=(Math.floor((lo+1e-7)/step)+1)*step
    if(hi<=cut+1e-7)continue
    const a:PaintPoint[]=[],b:PaintPoint[]=[]
    let prev=poly[poly.length-1]
    for(const v of poly){
      const u=prev[plane]-cut,w=v[plane]-cut
      if(u*w<0){
        const t=u/(u-w),x=prev[0]+t*(v[0]-prev[0]),z=prev[1]+t*(v[1]-prev[1])
        const p:PaintPoint=[x,z,x+z]
        a.push(p);b.push(p)
      }
      if(w<=0)a.push(v)
      if(w>=0)b.push(v)
      prev=v
    }
    drape(a,plane+1,step,tile,batch)
    drape(b,plane,step,tile,batch)
    return
  }
  const base=batch.p.length/3,h=tile.h
  for(const [x,z] of poly){
    const i=Math.min(192-step,Math.floor(x/step)*step)
    const k=Math.min(192-step,Math.floor(z/step)*step)
    const u=(x-i)/step,v=(z-k)/step,p=i+193*k,q=193*step
    const a=h[p],b=h[p+step],c=h[p+q],d=h[p+q+step]
    const y=u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v)
    batch.vertex([x+tile.x,y*.01+.004,z+tile.z],0xe2dfd1)
  }
  // Clipping at a centimetre-rounded corner can leave coincident vertices.
  for(let i=2;i<poly.length;i++){
    const [x,z]=poly[0],a=poly[i-1],b=poly[i]
    if(Math.abs((a[0]-x)*(b[1]-z)-(b[0]-x)*(a[1]-z))>1e-10)
      batch.i.push(base,base+i-1,base+i)
  }
}

export function crosswalks(tile:PaintTile & {crosswalks:unknown},level:number,batch:PaintBatch){
  if(!record(tile.crosswalks))throw new Error('Bad RC tile crossings')
  for(const row of Object.values(tile.crosswalks)){
    if(!list(row)||!list(row[3]))throw new Error('Bad RC tile crossing')
    for(const ring of row[3]){
      if(!numbers(ring)||ring.length%2)throw new Error('Bad RC tile crossing ring')
      const poly:PaintPoint[]=[]
      for(let i=0;i<ring.length;i+=2){
        const x=ring[i]*.01,z=ring[i+1]*.01
        poly.push([x,z,x+z])
      }
      drape(poly,0,1<<level,tile,batch)
    }
  }
}
