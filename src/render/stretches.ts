import {Box3,Frustum,InstancedMesh,Matrix4,Mesh,SkinnedMesh,Vector3,type BufferGeometry,type Material,type Object3D,type PerspectiveCamera} from 'three'
import {facesOf,glows,tooFine,type Faces} from './behind.js'
import {isPacked} from './cold.js'
import {frustumOf} from './depth.js'

/** A shape of so many metres and triangles is drawn in stretches of about this length. */
const LONG=300,MANY=2500,STRETCH=60

interface Stretch {box:Box3;end:number}

/** Sort the triangles of a shape along its length. The index is the same one, in another order. */
export function sortAlong(geometry:BufferGeometry,length=STRETCH):Stretch[]{
  if(!geometry.boundingBox)geometry.computeBoundingBox()
  const {min,max}=geometry.boundingBox!,wide=max.x-min.x,deep=max.z-min.z,across=wide>=deep
  // The accessors of Three are slow in a page that has used them for every kind of list.
  const {array:at,itemSize}=geometry.attributes.position,axis=across?0:2,{array}=geometry.index!,faces=array.length/3
  const n=Math.max(1,Math.round(Math.max(wide,deep)/length)),from=across?min.x:min.z,size=(across?wide:deep)/n*3
  const place=new Uint16Array(faces),counts=new Uint32Array(n)
  const along=(i:number)=>at[i*itemSize+axis]
  for(let f=0;f<faces;f++){
    const at=along(array[f*3])+along(array[f*3+1])+along(array[f*3+2])-3*from
    counts[place[f]=Math.min(n-1,Math.max(0,Math.floor(at/size)))]++
  }
  let end=0
  const starts=counts.map(count=>(end+=count)-count),rows:Stretch[]=Array.from(counts,(count,k)=>({box:new Box3(),end:(starts[k]+count)*3}))
  const old=array.slice()
  for(let f=0;f<faces;f++){
    const k=place[f],to=starts[k]++*3,{min:low,max:high}=rows[k].box
    for(let j=0;j<3;j++){
      const i=array[to+j]=old[f*3+j]
      const o=i*itemSize,x=at[o],y=at[o+1],z=at[o+2]
      if(x<low.x)low.x=x
      if(x>high.x)high.x=x
      if(y<low.y)low.y=y
      if(y>high.y)high.y=y
      if(z<low.z)low.z=z
      if(z>high.z)high.z=z
    }
  }
  return rows
}

const view=new Frustum(),eye=new Vector3(),clip=new Matrix4()

/** The driver of a phone stores every triangle in the view, and a bridge of a kilometre is one shape. Each eye draws it from the
 * first to the last stretch that it can see. On a phone, `lean`, what is thinner than a pixel there does not count. */
export function drawInStretches(root:Object3D,lean=false){
  root.traverse(o=>{
    if(!(o instanceof Mesh)||o instanceof InstancedMesh||o instanceof SkinnedMesh||Array.isArray(o.material)||!o.frustumCulled||(o.material as {positionNode?:unknown}).positionNode||Object.hasOwn(o,'onBeforeRender'))return
    const mesh:Mesh=o,{geometry}=mesh,{index,attributes:{position}}=geometry
    if(!index||!position||index.count<MANY*3||'data' in position||position.normalized||isPacked(position)||isPacked(index))return
    // Somebody else already draws only a part of it.
    if(geometry.groups.length||geometry.drawRange.start||Number.isFinite(geometry.drawRange.count))return
    if(!geometry.boundingBox)geometry.computeBoundingBox()
    const {min,max}=geometry.boundingBox!
    if(!(Math.max(max.x-min.x,max.z-min.z)>=LONG))return
    const rows=sortAlong(geometry),whole=geometry.drawRange,part={start:0,count:0}
    mesh.updateWorldMatrix(true,false)
    const boxes=rows.map(({box})=>box.isEmpty()?box:box.clone().applyMatrix4(mesh.matrixWorld))
    const faces:Faces[]|undefined=lean&&!glows(mesh.material as Material)?rows.map(({end},k)=>facesOf(geometry,mesh.matrixWorld,k?rows[k-1].end:0,end,1000)):undefined
    let casting=false
    mesh.onBeforeShadow=()=>{casting=true}
    mesh.onAfterShadow=()=>{casting=false}
    mesh.onBeforeRender=(renderer,_scene,camera)=>{
      if(casting)return
      frustumOf(view,clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera as PerspectiveCamera)
      eye.setFromMatrixPosition(camera.matrixWorld)
      const {elements}=camera.projectionMatrix,scale=elements[11]?elements[5]*renderer.domElement.height/2:Infinity
      let start=-1,end=0
      for(let k=0;k<rows.length;k++){
        const box=boxes[k]
        if(box.isEmpty()||!view.intersectsBox(box))continue
        if(faces){
          const {min,max}=box,far=Math.hypot(Math.max(min.x-eye.x,eye.x-max.x,0),Math.max(min.z-eye.z,eye.z-max.z,0))
          if(tooFine(faces[k],far,Math.max(Math.abs(eye.y-min.y),Math.abs(eye.y-max.y)),scale))continue
        }
        if(start<0)start=k?rows[k-1].end:0
        end=rows[k].end
      }
      part.start=Math.max(0,start)
      part.count=end-part.start
      geometry.drawRange=part
    }
    mesh.onAfterRender=()=>{if(!casting)geometry.drawRange=whole}
  })
}
