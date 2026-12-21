import {InstancedMesh,Mesh,Ray,Raycaster,Vector3,type BufferGeometry,type Matrix4,type Group,type Object3D} from 'three'
import type {Point} from '../stations/frame.js'

const size=2
const gx=(x:number)=>Math.floor(x/size)
const key=(x:number,z:number)=>x+':'+z

/** Index the immutable authored mesh once. Door leaves and the moving
 * tray use their live matrices. No large facade scan on each 60Hz tick. */
export function eastMeshProbe(root:Group,dynamicRoot?:Group){
  // Cells hold triples of offsets into the probe's double-precision world coordinates.
  const moving:Object3D[]=[],meshes:{geometry:BufferGeometry;matrixWorld:Matrix4}[]=[]
  let length=0
  root.updateMatrixWorld(true)
  function collect(o:Object3D){
    if(o===dynamicRoot||o instanceof InstancedMesh){moving.push(o);return}
    if(o instanceof Mesh&&o.geometry.hasAttribute('position')){
      meshes.push({geometry:o.geometry,matrixWorld:o.matrixWorld.clone()})
      length+=3*o.geometry.getAttribute('position').count
    }
    for(const c of o.children)collect(c)
  }
  collect(root)
  let positions:Float64Array
  const grid=new Map<string,Uint32Array>()
  const p0=new Vector3(),p1=new Vector3(),p2=new Vector3(),ab=new Vector3(),ac=new Vector3()
  function triangle(i:number,j:number,k:number){
    p0.fromArray(positions,i);p1.fromArray(positions,j);p2.fromArray(positions,k)
  }
  // Snapshot membership and transforms above. Expand static triangles only on first contact.
  function prepare(){
    if(positions)return
    positions=new Float64Array(length)
    const cells=new Map<string,number[]>()
    let start=0
    for(const o of meshes){
      const p=o.geometry.getAttribute('position'),index=o.geometry.index
      const n=index?.count??p.count
      for(let i=0;i<p.count;i++){
        p0.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld)
        p0.toArray(positions,start+3*i)
      }
      const offset=(i:number)=>start+3*(index?.getX(i)??i)
      for(let i=0;i+2<n;i+=3){
        const a=offset(i),b=offset(i+1),c=offset(i+2)
        triangle(a,b,c)
        if(ab.subVectors(p1,p0).cross(ac.subVectors(p2,p0)).lengthSq()<1e-14)continue
        const a0=gx(Math.min(p0.x,p1.x,p2.x)),a1=gx(Math.max(p0.x,p1.x,p2.x))
        const b0=gx(Math.min(p0.z,p1.z,p2.z)),b1=gx(Math.max(p0.z,p1.z,p2.z))
        for(let x=a0;x<=a1;x++)for(let z=b0;z<=b1;z++){
          const k=key(x,z),g=cells.get(k)
          if(g)g.push(a,b,c)
          else cells.set(k,[a,b,c])
        }
      }
      start+=3*p.count
    }
    for(const [k,cell] of cells)grid.set(k,new Uint32Array(cell))
    meshes.length=0
  }
  const ray=new Ray(),cast=new Raycaster(),a=new Vector3(),v=new Vector3(),hit=new Vector3(),down=new Vector3(0,-1,0)
  function floor(from:Point,x:number,z:number){
    prepare()
    a.set(x,from[1]+.245,z);ray.set(a,down)
    let top:number|undefined
    const tryY=(y:number)=>{
      if(Math.abs(y-from[1])<=.205&&(top===undefined||y>top))top=y
    }
    const cell=grid.get(key(gx(x),gx(z)))
    if(cell)for(let i=0;i<cell.length;i+=3){
      triangle(cell[i],cell[i+1],cell[i+2])
      if(ray.intersectTriangle(p0,p1,p2,false,hit))tryY(hit.y)
    }
    if(moving.length){
      cast.set(a,down);cast.near=0;cast.far=.475
      for(const hit of cast.intersectObjects(moving,true))tryY(hit.point.y)
    }
    return top
  }
  function contact(from:Point,x:number,z:number,backing?:(foot:Point,x:number,z:number)=>number|undefined){
    const support=(p:Point,x:number,z:number)=>floor(p,x,z)??backing?.(p,x,z)
    const y=support(from,x,z)
    if(y===undefined)return
    for(const [u,v] of [[-.19,0],[.19,0],[0,-.19],[0,.19]]){
      const h=support([x,y,z],x+u,z+v)
      if(h===undefined||Math.abs(h-y)>.204)return
    }
    return y
  }
  let debug:string|undefined
  function body(from:Point,to:Point,includeMoving=true){
    debug=undefined
    const dx=to[0]-from[0],dz=to[2]-from[2],m=Math.hypot(dx,dz)
    if(m<.00001)return false
    prepare()
    for(const w of [-.26,0,.26])for(const h of [.31,1.02,1.67]){
      a.set(from[0]-w*dz/m,from[1]+h,from[2]+w*dx/m)
      v.set(dx,to[1]-from[1],dz)
      const length=v.length()+.001, lx=gx(Math.min(a.x,a.x+dx)),hx=gx(Math.max(a.x,a.x+dx))
      const lz=gx(Math.min(a.z,a.z+dz)),hz=gx(Math.max(a.z,a.z+dz))
      v.normalize();ray.set(a,v)
      for(let x=lx;x<=hx;x++)for(let z=lz;z<=hz;z++){
        const cell=grid.get(key(x,z))
        if(!cell)continue
        for(let i=0;i<cell.length;i+=3){
          triangle(cell[i],cell[i+1],cell[i+2])
          if(ray.intersectTriangle(p0,p1,p2,false,hit)&&hit.distanceToSquared(a)<=length*length){debug=JSON.stringify({normal:[p0.toArray(),p1.toArray(),p2.toArray()],hit:hit.toArray(),origin:a.toArray(),w,h});return true}
        }
      }
      if(includeMoving&&moving.length){
        cast.set(a,v);cast.near=.00001;cast.far=length
        const result=cast.intersectObjects(moving,true)[0]
        if(result){debug=JSON.stringify({dynamic:result.object.name,at:result.point.toArray(),w,h});return true}
      }
    }
    return false
  }
  return {contact,body,renderedFloor:floor,debug:()=>debug}
}
