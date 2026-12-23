import {InstancedMesh,Matrix4,Mesh,Vector3,type Group,type Object3D} from 'three'
import {Batch,type Point} from '../platforms/frame.js'

export interface Area {l:number;r:number;back:number;front:number;low:number;high:number}

/** The lowest thing drawn over a point of an area, above a height. */
export function overhead(roots:Iterable<Object3D>,{l,r,back,front,low,high}:Area){
  const found:number[][]=[],centre=new Vector3(),place=new Matrix4()
  const middle=new Vector3((l+r)/2,(low+high)/2,(back+front)/2),reach=middle.distanceTo(new Vector3(l,low,back))
  const corners=[new Vector3(),new Vector3(),new Vector3()],[a,b,c]=corners,origin=new Matrix4()
  function look(o:Object3D){
    if(!(o instanceof Mesh))return
    const {geometry}=o,index=geometry.index
    if(!geometry.getAttribute('position'))return
    if(!geometry.boundingSphere)geometry.computeBoundingSphere()
    const copies=o instanceof InstancedMesh?o.count:1
    for(let n=0;n<copies;n++){
      place.copy(o.matrixWorld)
      if(o instanceof InstancedMesh){
        o.getMatrixAt(n,place)
        place.premultiply(o.matrixWorld)
      }
      const {center,radius}=geometry.boundingSphere!
      if(centre.copy(center).applyMatrix4(place).distanceTo(middle)>radius*place.getMaxScaleOnAxis()+reach)continue
      const {array}=geometry.getAttribute('position'),count=index?index.count:array.length/3
      const still=place.equals(origin)
      for(let i=0;i<count;i+=3){
        for(let k=0;k<3;k++){
          const at=3*(index?index.getX(i+k):i+k),p=corners[k]
          p.set(array[at],array[at+1],array[at+2])
          if(!still)p.applyMatrix4(place)
        }
        if(Math.max(a.x,b.x,c.x)<l||Math.min(a.x,b.x,c.x)>r||Math.max(a.z,b.z,c.z)<back||Math.min(a.z,b.z,c.z)>front||
          Math.max(a.y,b.y,c.y)<low||Math.min(a.y,b.y,c.y)>high)continue
        const turn=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z)
        if(Math.abs(turn)>1e-6)found.push([a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z,turn])
      }
    }
  }
  for(const root of roots){
    root.updateWorldMatrix(true,true)
    root.traverse(look)
  }
  return (x:number,z:number,from=low)=>{
    let height:number|undefined
    for(const [ax,ay,az,bx,by,bz,cx,cy,cz,turn] of found){
      const u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/turn,v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/turn
      if(u< -1e-4||v< -1e-4||u+v>1.0001)continue
      const y=u*ay+v*by+(1-u-v)*cy
      if(y>from&&y<=high&&(height===undefined||y<height))height=y
    }
    return height
  }
}

export interface Hanger {
  /** The middle of its foot on top of what it carries. */
  foot:Point
  width:number
}
/** No ceiling of a hall is further above its screens. */
const longest=7
/** A rod may move this far along its screen to clear a lamp. */
const slides=[0,.1,-.1,.2,-.2,.3,-.3,.4,-.4]

/** Draw rods from the things they carry up to what is really drawn above them. `along` runs along the screen. */
export function hang(host:Group,roots:Iterable<Object3D>,world:(p:Point)=>Point,along:readonly [number,number],
  rods:readonly Hanger[],color:number){
  const feet=rods.map(({foot})=>world(foot)),xs=feet.map(p=>p[0]),zs=feet.map(p=>p[2]),low=Math.min(...feet.map(p=>p[1]))+.02
  const above=overhead(roots,{l:Math.min(...xs)-1,r:Math.max(...xs)+1,back:Math.min(...zs)-1,front:Math.max(...zs)+1,low,high:low+longest})
  const batch=new Batch(world)
  let found=false
  for(const {foot:[x,y,z],width} of rods){
    let best:{x:number;z:number;top:number;spread:number}|undefined
    for(const slide of slides){
      const u=x+along[0]*slide,v=z+along[1]*slide,base=world([u,y,v])
      const probe=(d:number,e:number)=>{
        const p=world([u+d,y,v+e])
        return above(p[0],p[2])
      }
      const top=probe(0,0)
      if(top===undefined)continue
      // A lamp or a narrow strip gives way beside the rod. A ceiling or a beam does not.
      const spread=Math.max(...[[.1,0],[-.1,0],[0,.1],[0,-.1]].map(([d,e])=>Math.abs((probe(d,e)??Infinity)-top)))
      if(!best||spread<best.spread-.05)best={x:u,z:v,top:top-base[1],spread}
      if(spread<.15)break
    }
    if(!best)continue
    found=true
    batch.box(best.x,y,best.z,width,best.top+.01,width,color)
  }
  return found?batch.finish(host):undefined
}
