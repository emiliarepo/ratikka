import {BufferAttribute,BufferGeometry,InstancedMesh,Mesh,SkinnedMesh,Texture,type Material,type Object3D} from 'three'
import {drawnSize} from './drawn.js'

/** A piece must have this many triangles on both sides to be worth two. */
const LEAST=400
/** Signs have few triangles, but the page paints a sheet of several megabytes for them. One sign at a street door must not make
 * the tram above wait for all those on the platform. */
const painted=(material:Material|Material[])=>([material].flat().flatMap(m=>Object.values(m)) as unknown[]).some(value=>value instanceof Texture&&!value.isRenderTargetTexture&&!!drawnSize(value))

/** One of the two halves as a shape of its own, with the corners it uses and no others. A station has hundreds of thousands of
 * corners, and a list of them that grows would leave a phone with far more memory in pieces than the shapes take. */
function part(from:BufferGeometry,sides:Uint8Array,side:number,triangles:number){
  const {attributes}=from,index=from.index?.array,own=new Int32Array(attributes.position.count).fill(-1),corners=new Uint32Array(triangles*3),used=new Uint32Array(Math.min(corners.length,own.length))
  let n=0,count=0
  for(let t=0;t<sides.length;t++)if(sides[t]===side)for(let i=t*3;i<t*3+3;i++){
    const v=index?index[i]:i
    if(own[v]<0){used[count]=v;own[v]=count++}
    corners[n++]=own[v]
  }
  const shape=new BufferGeometry()
  for(const [name,list] of Object.entries(attributes)){
    const {itemSize:size,array,normalized}=list as BufferAttribute,out=new (array.constructor as Float32ArrayConstructor)(count*size)
    for(let i=0;i<count;i++)for(let k=0,v=used[i]*size;k<size;k++)out[i*size+k]=array[v+k]
    shape.setAttribute(name,new BufferAttribute(out,size,normalized))
  }
  shape.setIndex(new BufferAttribute(count>65535?corners:Uint16Array.from(corners),1))
  shape.name=from.name
  return shape
}

/** Hang what lies wholly below this height beside the rest of each large piece, so that from the street a phone need not hold it.
 * Call it while the shapes are new. */
export function splitStoreys(root:Object3D,height:number){
  root.updateWorldMatrix(true,true)
  const pieces:Mesh<BufferGeometry>[]=[],uses=new Map<BufferGeometry,number>()
  root.traverse(o=>{
    if(!(o instanceof Mesh))return
    uses.set(o.geometry,(uses.get(o.geometry)??0)+1)
    if(!(o instanceof InstancedMesh||o instanceof SkinnedMesh)&&!Array.isArray(o.material))pieces.push(o)
  })
  for(const piece of pieces){
    const {geometry}=piece,{attributes,groups,drawRange,morphAttributes}=geometry,{position}=attributes,index=geometry.index?.array
    if(uses.get(geometry)!==1||groups.length||drawRange.start||Number.isFinite(drawRange.count)||Object.keys(morphAttributes).length||
      Object.values(attributes).some(a=>!(a instanceof BufferAttribute)||a.count!==position.count||'isInstancedBufferAttribute' in a))continue
    const count=index?.length??position.count,least=painted(piece.material)?1:LEAST
    if(count<least*6)continue
    const [,a,,,,b,,,,c,,,,d]=piece.matrixWorld.elements
    const deep=new Uint8Array(position.count)
    const xyz=position.itemSize===3&&position.array instanceof Float32Array&&!position.normalized?position.array:undefined
    if(xyz)for(let v=0,i=0;v<deep.length;v++,i+=3)deep[v]=Number(a*xyz[i]+b*xyz[i+1]+c*xyz[i+2]+d<height)
    else for(let v=0;v<deep.length;v++)deep[v]=Number(a*position.getX(v)+b*position.getY(v)+c*position.getZ(v)+d<height)
    // One for each triangle that lies wholly below.
    const sides=new Uint8Array(Math.ceil(count/3))
    let below=0
    for(let t=0;t<sides.length;t++){
      const i=t*3
      below+=sides[t]=index?deep[index[i]]&deep[index[i+1]]&deep[index[i+2]]:deep[i]&deep[i+1]&deep[i+2]
    }
    const above=sides.length-below
    if(Math.min(above,below)<least)continue
    const under=new Mesh(part(geometry,sides,1,below),piece.material)
    under.name=piece.name
    under.castShadow=piece.castShadow
    under.receiveShadow=piece.receiveShadow
    under.renderOrder=piece.renderOrder
    under.layers.mask=piece.layers.mask
    // Whoever changes the finish of the piece means all of it.
    Object.defineProperty(under,'material',{get:()=>piece.material,set(){}})
    under.userData=piece.userData
    under.onBeforeRender=piece.onBeforeRender
    piece.geometry=part(geometry,sides,0,above)
    piece.add(under)
    geometry.dispose()
  }
}
