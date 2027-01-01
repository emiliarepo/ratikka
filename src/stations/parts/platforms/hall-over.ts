import type {Mesh} from 'three'
import {Matrix4,Vector3} from 'three'

/** Metres above the eye where the ceiling of a hall may hang, and metres after which a walker looks up again. */
const LOW=.2,HIGH=9,STEP=.6
const painted=new Set<Mesh>()
let changes=0
/** Tells of walls and ceilings that hold the light of their own lamps in their paint. Returns how to take them back. */
export function paintedHall(mesh:Mesh){
  painted.add(mesh)
  changes++
  return ()=>{if(painted.delete(mesh))changes++}
}
const shown=(o:Mesh['parent']|Mesh)=>{for(let at=o;at;at=at.parent)if(!at.visible)return false;return true}
const back=new Matrix4(),eye=new Vector3(),last=new Vector3(Infinity,0,0)
let seen=-1,over=false
function covers(mesh:Mesh){
  const {geometry:g}=mesh
  if(!g.boundingBox)g.computeBoundingBox()
  const box=g.boundingBox!,p=g.attributes.position,i=g.index
  eye.copy(last).applyMatrix4(back.copy(mesh.matrixWorld).invert())
  const {x,y,z}=eye
  if(!i||x<box.min.x||x>box.max.x||z<box.min.z||z>box.max.z||box.max.y<y+LOW||box.min.y>y+HIGH)return false
  for(let k=0;k<i.count;k+=3){
    const a=i.getX(k),b=i.getX(k+1),c=i.getX(k+2)
    const ax=p.getX(a)-x,az=p.getZ(a)-z,bx=p.getX(b)-x,bz=p.getZ(b)-z,cx=p.getX(c)-x,cz=p.getZ(c)-z
    const u=bx*cz-bz*cx,v=cx*az-cz*ax,w=ax*bz-az*bx,all=u+v+w
    if(Math.abs(all)<1e-9||u*all<0||v*all<0||w*all<0)continue
    const high=(p.getY(a)*u+p.getY(b)*v+p.getY(c)*w)/all-y
    if(high>LOW&&high<HIGH)return true
  }
  return false
}
/** Does a ceiling with the light of a hall in its paint hang over this place? A ticket hall at the level of the street lies under no ground that could tell. */
export function hallOver(place:{x:number;y:number;z:number}){
  if(seen!==changes||last.distanceToSquared(place as Vector3)>STEP*STEP){
    seen=changes
    last.set(place.x,place.y,place.z)
    over=[...painted].some(mesh=>shown(mesh)&&covers(mesh))
  }
  return over
}
