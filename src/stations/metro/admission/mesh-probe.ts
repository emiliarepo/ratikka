import {Box3,InstancedMesh,Matrix4,Mesh,Ray,Raycaster,Vector3,type BufferAttribute,type InterleavedBufferAttribute,type Intersection,type Group,type Object3D} from 'three'
import type {Point} from '../../parts/platforms/frame.js'

/** Metres to a cell, and cells to the side of a block. */
const size=2,block=16
const gx=(x:number)=>Math.floor(x/size)
const key=(x:number,z:number)=>x+':'+z

/** Index the immutable authored mesh once. Door leaves and the moving
 * tray use their live matrices. No large facade scan on each 60Hz tick. */
export function eastMeshProbe(root:Group,dynamicRoot?:Group){
  // Keep the original buffers and frozen transform. Each cell stores mesh/triangle pairs.
  const moving:Object3D[]=[],meshes:{
    p:BufferAttribute|InterleavedBufferAttribute;index:BufferAttribute|null;matrixWorld:Matrix4
  }[]=[]
  root.updateMatrixWorld(true)
  function collect(o:Object3D){
    if(o===dynamicRoot||o instanceof InstancedMesh){
      moving.push(o)
      // With a box, a ray that misses a shape leaves its triangles alone.
      o.traverse(m=>{if(m instanceof Mesh&&m.geometry.hasAttribute('position'))m.geometry.computeBoundingBox()})
      return
    }
    if(o instanceof Mesh&&o.geometry.hasAttribute('position')){
      meshes.push({p:o.geometry.getAttribute('position'),index:o.geometry.index,matrixWorld:o.matrixWorld.clone()})
    }
    for(const c of o.children)collect(c)
  }
  collect(root)
  const grid=new Map<string,Uint32Array>(),blocks=new Set<string>()
  const p0=new Vector3(),p1=new Vector3(),p2=new Vector3(),ab=new Vector3(),ac=new Vector3()
  function triangle(mesh:number,i:number){
    const {p,index,matrixWorld}=meshes[mesh]
    p0.fromBufferAttribute(p,index?index.getX(i):i).applyMatrix4(matrixWorld)
    p1.fromBufferAttribute(p,index?index.getX(i+1):i+1).applyMatrix4(matrixWorld)
    p2.fromBufferAttribute(p,index?index.getX(i+2):i+2).applyMatrix4(matrixWorld)
  }
  /** The smallest and largest x, then z, of each shape in the world. */
  let reaches:Float64Array[]|undefined
  const measure=()=>meshes.map(({p,matrixWorld})=>{
    const reach=Float64Array.of(Infinity,-Infinity,Infinity,-Infinity)
    for(let i=0;i<p.count;i++){
      const {x,z}=p0.fromBufferAttribute(p,i).applyMatrix4(matrixWorld)
      if(x<reach[0])reach[0]=x
      if(x>reach[1])reach[1]=x
      if(z<reach[2])reach[2]=z
      if(z>reach[3])reach[3]=z
    }
    return reach
  })
  /** Index one block, as nobody walks through a whole station at once. */
  function prepare(bx:number,bz:number){
    reaches??=measure()
    const west=bx*block,north=bz*block,east=west+block-1,south=north+block-1
    // Count first, so each cell is allocated once at its final size.
    const counts=new Uint32Array(block*block),cells=new Array<Uint32Array|undefined>(block*block)
    const still=new Matrix4()
    for(const fill of [false,true]){
      for(const [mesh,{p,index,matrixWorld}] of meshes.entries()){
        const [l,r,t,b]=reaches[mesh]
        if(gx(r)<west||gx(l)>east||gx(b)<north||gx(t)>south)continue
        const n=index?.count??p.count
        const xyz=matrixWorld.equals(still)&&'isBufferAttribute' in p&&p.itemSize===3&&p.array instanceof Float32Array&&!index?.normalized?p.array:undefined
        const indices=index?.array
        for(let i=0;i+2<n;i+=3){
          // The common case is a static, untranslated float position buffer.
          if(xyz){
            p0.fromArray(xyz,3*(indices?indices[i]:i))
            p1.fromArray(xyz,3*(indices?indices[i+1]:i+1))
            p2.fromArray(xyz,3*(indices?indices[i+2]:i+2))
          }else triangle(mesh,i)
          const a0=Math.max(west,gx(Math.min(p0.x,p1.x,p2.x))),a1=Math.min(east,gx(Math.max(p0.x,p1.x,p2.x)))
          const b0=Math.max(north,gx(Math.min(p0.z,p1.z,p2.z))),b1=Math.min(south,gx(Math.max(p0.z,p1.z,p2.z)))
          if(a0>a1||b0>b1||ab.subVectors(p1,p0).cross(ac.subVectors(p2,p0)).lengthSq()<1e-14)continue
          for(let x=a0;x<=a1;x++)for(let z=b0;z<=b1;z++){
            const k=(x-west)*block+z-north
            if(!fill){counts[k]+=2;continue}
            const rows=cells[k]!
            // What is left to fill counts down from the end.
            rows[rows.length-counts[k]]=mesh
            rows[rows.length-counts[k]+1]=i
            counts[k]-=2
          }
        }
      }
      if(!fill)for(const [k,count] of counts.entries())if(count){
        cells[k]=new Uint32Array(count)
        grid.set(key(west+Math.floor(k/block),north+k%block),cells[k]!)
      }
    }
  }
  function cellAt(x:number,z:number){
    const bx=Math.floor(x/block),bz=Math.floor(z/block),name=key(bx,bz)
    if(!blocks.has(name)){
      prepare(bx,bz)
      blocks.add(name)
    }
    return grid.get(key(x,z))
  }
  // Boxes around the triangles of the cells somebody has walked through, a little too large.
  const boxes=new Map<Uint32Array,Float32Array>()
  function boxesOf(cell:Uint32Array){
    let rows=boxes.get(cell)
    if(rows)return rows
    boxes.set(cell,rows=new Float32Array(cell.length*3))
    for(let i=0;i<cell.length;i+=2){
      triangle(cell[i],cell[i+1])
      for(const [k,axis] of (['x','y','z'] as const).entries()){
        rows[i*3+k]=Math.min(p0[axis],p1[axis],p2[axis])-.01
        rows[i*3+k+3]=Math.max(p0[axis],p1[axis],p2[axis])+.01
      }
    }
    return rows
  }
  // Boxes around the copies of a repeated shape, until one of them moves.
  const copies=new Map<InstancedMesh,{version:number;world:Matrix4;rows:Float32Array}>()
  const matrix=new Matrix4(),box=new Box3(),single=new Mesh()
  function copiesOf(mesh:InstancedMesh){
    const {instanceMatrix:{version},matrixWorld,geometry,count}=mesh,old=copies.get(mesh)
    if(old?.version===version&&old.rows.length===count*6&&old.world.equals(matrixWorld))return old.rows
    const rows=old?.rows.length===count*6?old.rows:new Float32Array(count*6)
    if(!geometry.boundingBox)geometry.computeBoundingBox()
    for(let n=0;n<count;n++){
      mesh.getMatrixAt(n,matrix)
      box.copy(geometry.boundingBox!).applyMatrix4(matrix.premultiply(matrixWorld))
      for(const [k,axis] of (['x','y','z'] as const).entries()){
        rows[n*6+k]=box.min[axis]-.01
        rows[n*6+k+3]=box.max[axis]+.01
      }
    }
    copies.set(mesh,{version,world:matrixWorld.clone(),rows})
    return rows
  }
  /** What `cast` hits among the moving parts and the repeated shapes. Its ray stays between these two corners. */
  function struck(x0:number,y0:number,z0:number,x1:number,y1:number,z1:number){
    const hits:Intersection[]=[]
    const visit=(o:Object3D)=>{
      if(o instanceof InstancedMesh){
        const rows=copiesOf(o)
        for(let n=0,k=0;k<rows.length;n++,k+=6){
          if(x1<rows[k]||x0>rows[k+3]||y1<rows[k+1]||y0>rows[k+4]||z1<rows[k+2]||z0>rows[k+5])continue
          o.getMatrixAt(n,matrix)
          single.geometry=o.geometry;single.material=o.material
          single.matrixWorld.multiplyMatrices(o.matrixWorld,matrix)
          const before=hits.length
          single.raycast(cast,hits)
          for(const hit of hits.slice(before))hit.object=o
        }
      }else o.raycast(cast,hits)
      for(const child of o.children)visit(child)
    }
    for(const o of moving)visit(o)
    return hits
  }
  const ray=new Ray(),cast=new Raycaster(),a=new Vector3(),v=new Vector3(),hit=new Vector3(),down=new Vector3(0,-1,0)
  function floor(from:Point,x:number,z:number){
    a.set(x,from[1]+.245,z);ray.set(a,down)
    let top:number|undefined
    const tryY=(y:number)=>{
      if(Math.abs(y-from[1])<=.205&&(top===undefined||y>top))top=y
    }
    const cell=cellAt(gx(x),gx(z))
    const rows=cell&&boxesOf(cell)
    if(cell&&rows)for(let i=0,k=0;i<cell.length;i+=2,k+=6){
      if(x<rows[k]||x>rows[k+3]||z<rows[k+2]||z>rows[k+5]||from[1]+.205<rows[k+1]||from[1]-.205>rows[k+4])continue
      triangle(cell[i],cell[i+1])
      if(ray.intersectTriangle(p0,p1,p2,false,hit))tryY(hit.y)
    }
    if(moving.length){
      cast.set(a,down);cast.near=0;cast.far=.475
      for(const hit of struck(x,a.y-cast.far,z,x,a.y,z))tryY(hit.point.y)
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
    for(const w of [-.26,0,.26])for(const h of [.31,1.02,1.67]){
      a.set(from[0]-w*dz/m,from[1]+h,from[2]+w*dx/m)
      v.set(dx,to[1]-from[1],dz)
      const length=v.length()+.001, lx=gx(Math.min(a.x,a.x+dx)),hx=gx(Math.max(a.x,a.x+dx))
      const lz=gx(Math.min(a.z,a.z+dz)),hz=gx(Math.max(a.z,a.z+dz))
      v.normalize();ray.set(a,v)
      const ex=a.x+v.x*length,ey=a.y+v.y*length,ez=a.z+v.z*length
      const x0=Math.min(a.x,ex),x1=Math.max(a.x,ex),y0=Math.min(a.y,ey),y1=Math.max(a.y,ey),z0=Math.min(a.z,ez),z1=Math.max(a.z,ez)
      for(let x=lx;x<=hx;x++)for(let z=lz;z<=hz;z++){
        const cell=cellAt(x,z)
        if(!cell)continue
        const rows=boxesOf(cell)
        for(let i=0,k=0;i<cell.length;i+=2,k+=6){
          if(x1<rows[k]||x0>rows[k+3]||y1<rows[k+1]||y0>rows[k+4]||z1<rows[k+2]||z0>rows[k+5])continue
          triangle(cell[i],cell[i+1])
          if(ray.intersectTriangle(p0,p1,p2,false,hit)&&hit.distanceToSquared(a)<=length*length){debug=JSON.stringify({normal:[p0.toArray(),p1.toArray(),p2.toArray()],hit:hit.toArray(),origin:a.toArray(),w,h});return true}
        }
      }
      if(includeMoving&&moving.length){
        cast.set(a,v);cast.near=.00001;cast.far=length
        const [result]=struck(x0,y0,z0,x1,y1,z1)
        if(result){debug=JSON.stringify({dynamic:result.object.name,at:result.point.toArray(),w,h});return true}
      }
    }
    return false
  }
  return {contact,body,renderedFloor:floor,debug:()=>debug}
}
