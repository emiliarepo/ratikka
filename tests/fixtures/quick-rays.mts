// Import this file in a test that sends many rays through a whole room. three.js looks at every triangle
// of a mesh for each ray. This finds the few near the ray in a tree of boxes first, and three.js then
// checks those as before, so the hits stay the same. tests/quick-rays.test.mts compares both.
import {Mesh,SkinnedMesh,type BufferAttribute,type BufferGeometry,type InterleavedBufferAttribute,type Intersection,type Ray,type Raycaster} from 'three'

type Compute=(this:Mesh,raycaster:Raycaster,hits:Intersection[],ray:Ray)=>void
type Positions=BufferAttribute|InterleavedBufferAttribute
interface Tree {boxes:Float64Array;order:Uint32Array;nodes:number[];positions:Positions;index:BufferAttribute|null;version:number}
/** Smaller meshes are as quick without a tree. */
const SMALL=48
const LEAF=6
/** The boxes are a little larger than the triangles, for rounding. */
const SPARE=1e-4
const proto=Mesh.prototype as unknown as {_computeIntersections:Compute}
export const everyTriangle=proto._computeIntersections
const trees=new WeakMap<BufferGeometry,Tree>()
const version=(p:Positions)=>'data' in p?p.data.version:p.version

function plant(positions:Positions,index:BufferAttribute|null):Tree{
  const n=Math.floor((index?.count??positions.count)/3),boxes=new Float64Array(n*6),order=Uint32Array.from({length:n},(_,i)=>i)
  for(let i=0;i<n;i++){
    boxes.fill(Infinity,i*6,i*6+3)
    boxes.fill(-Infinity,i*6+3,i*6+6)
    for(let j=i*3;j<i*3+3;j++){
      const v=index?index.getX(j):j
      for(let k=0;k<3;k++){
        const x=positions.getComponent(v,k)
        boxes[i*6+k]=Math.min(boxes[i*6+k],x-SPARE)
        boxes[i*6+3+k]=Math.max(boxes[i*6+3+k],x+SPARE)
      }
    }
  }
  // Each node takes nine numbers: its box, the second child or -1, and the first triangle and their count.
  const nodes:number[]=[]
  function grow(from:number,to:number){
    const at=nodes.length,box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]
    for(let i=from;i<to;i++)for(let k=0;k<3;k++){
      box[k]=Math.min(box[k],boxes[order[i]*6+k])
      box[k+3]=Math.max(box[k+3],boxes[order[i]*6+k+3])
    }
    nodes.push(...box,-1,from,to-from)
    if(to-from<=LEAF)return
    const wide=[0,1,2].reduce((a,b)=>box[b+3]-box[b]>box[a+3]-box[a]?b:a)
    const middle=(i:number)=>boxes[i*6+wide]+boxes[i*6+wide+3]
    order.subarray(from,to).sort((a,b)=>middle(a)-middle(b))
    const half=(from+to)>>1
    grow(from,half)
    nodes[at+6]=nodes.length
    grow(half,to)
  }
  grow(0,n)
  return {boxes,order,nodes,positions,index,version:version(positions)}
}

function crosses(box:ArrayLike<number>,at:number,o:readonly number[],d:readonly number[],near:number,far:number){
  for(let k=0;k<3;k++){
    const low=box[at+k],high=box[at+k+3]
    if(d[k]===0){
      if(o[k]<low||o[k]>high)return false
      continue
    }
    const a=(low-o[k])/d[k],b=(high-o[k])/d[k]
    near=Math.max(near,Math.min(a,b))
    far=Math.min(far,Math.max(a,b))
    if(near>far)return false
  }
  return true
}

const quick:Compute=function(raycaster,hits,ray){
  const {geometry}=this,{index}=geometry,positions=geometry.getAttribute('position') as Positions|undefined
  if(!positions||(index?.count??positions.count)/3<SMALL||this instanceof SkinnedMesh||Object.keys(geometry.morphAttributes).length){
    everyTriangle.call(this,raycaster,hits,ray)
    return
  }
  let tree=trees.get(geometry)
  if(!tree||tree.positions!==positions||tree.index!==index||tree.version!==version(positions))trees.set(geometry,tree=plant(positions,index))
  const o=ray.origin.toArray(),d=ray.direction.toArray()
  // A metre of the world along this ray, in the units of the mesh.
  const start=ray.origin.clone().applyMatrix4(this.matrixWorld)
  const unit=1/ray.origin.clone().add(ray.direction).applyMatrix4(this.matrixWorld).distanceTo(start)
  const near=raycaster.near*unit-SPARE,far=raycaster.far*unit+SPARE
  const {boxes,order,nodes}=tree,found:number[]=[],open=[0]
  for(let at=open.pop();at!==undefined;at=open.pop()){
    if(!crosses(nodes,at,o,d,near,far))continue
    if(nodes[at+6]>=0){
      open.push(at+9,nodes[at+6])
      continue
    }
    for(let i=nodes[at+7];i<nodes[at+7]+nodes[at+8];i++)if(crosses(boxes,order[i]*6,o,d,near,far))found.push(order[i])
  }
  const range=geometry.drawRange
  try{
    for(const i of found.sort((a,b)=>a-b)){
      if(i*3<range.start||i*3+3>range.start+range.count)continue
      geometry.drawRange={start:i*3,count:3}
      everyTriangle.call(this,raycaster,hits,ray)
    }
  }finally{geometry.drawRange=range}
}
proto._computeIntersections=quick
