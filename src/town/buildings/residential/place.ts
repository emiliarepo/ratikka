import * as T from 'three'
import {inside,type Residence} from './layout.js'
import type {Tile} from '../../ground/spatial.js'

/** The tint of a lamp. No paint has more than 1 of red, so the material knows by it what glows at night. */
export const LAMP=new T.Color(1.1,.9,.66)

export type Instance=[matrix:T.Matrix4,tint:number|T.Color]

// Positive local Z faces out. Instanced unit boxes use metre dimensions.
// Shear the coping along its actual eaves rather than flattening pitched roofs.
export function frame(batch:Instance[],x:number,z:number,dx:number,dz:number){
  return (u:number,y:number,d:number,w:number,h:number,depth:number,color:number|T.Color,rise=0)=>{
    batch.push([new T.Matrix4().set(
      dx*w,0,-dz*depth,x+dx*u-dz*d,
      rise,h,0,y,
      dz*w,0,dx*depth,z+dz*u+dx*d,
      0,0,0,1),color])
  }
}

export function clearance(tile:Tile,b:Pick<Residence,'rings'>,x:number,z:number,dx:number,dz:number,w:number,depth:number,across=false){
  let grade=-Infinity
  for(let i=0,n=Math.ceil(w/.6);i<=n;i++){
    const u=w*(i/n-.5)
    for(const d of [.28,depth*.62,depth+.18]){
      const X=x+dx*u-dz*d,Z=z+dz*u+dx*d
      if(inside(b,X,Z))return Infinity
      const a=Math.floor((X-tile.x)*tile.factor),c=Math.floor((Z-tile.z)*tile.factor)
      if(a<0||c<0||a>=192*tile.factor||c>=192*tile.factor){
        if(!across)return Infinity
        // A long building runs on into the next tile. Take the ground at the edge.
        const i=Math.max(0,Math.min(192,Math.round(X-tile.x))),k=Math.max(0,Math.min(192,Math.round(Z-tile.z)))
        grade=Math.max(grade,tile.h[i+193*k]*.01)
        continue
      }
      const id=tile.ground[(c+1)*tile.dim+a+1]
      if([7,8,13,16,18,20,22].includes(id))return Infinity
      const bit=Math.round(X-tile.x)+193*Math.round(Z-tile.z)
      grade=Math.max(grade,tile.h[bit]*.01)
      if(d>1&&(tile.blocked[bit>>3]&(1<<(bit&7))))return Infinity
    }
  }
  return grade
}
