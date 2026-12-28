import {BufferAttribute,BufferGeometry,InstancedMesh,Mesh,SkinnedMesh,type Object3D} from 'three'

/** A piece must have this many triangles on both sides to be worth two. */
const LEAST=400

/** The triangles of a list as a shape of their own, with the corners they use and no others. */
function part(from:BufferGeometry,corners:readonly number[]){
  const own=new Map<number,number>(),index=corners.map(v=>{
    let at=own.get(v)
    if(at===undefined)own.set(v,at=own.size)
    return at
  })
  const shape=new BufferGeometry(),used=[...own.keys()]
  for(const [name,list] of Object.entries(from.attributes)){
    const {itemSize:size,array,normalized}=list as BufferAttribute,out=new (array.constructor as Float32ArrayConstructor)(used.length*size)
    for(const [i,v] of used.entries())for(let k=0;k<size;k++)out[i*size+k]=array[v*size+k]
    shape.setAttribute(name,new BufferAttribute(out,size,normalized))
  }
  shape.setIndex(new BufferAttribute(used.length>65535?new Uint32Array(index):new Uint16Array(index),1))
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
    const {geometry}=piece,{index,attributes,groups,drawRange,morphAttributes}=geometry,{position}=attributes
    if(uses.get(geometry)!==1||groups.length||drawRange.start||Number.isFinite(drawRange.count)||Object.keys(morphAttributes).length||
      Object.values(attributes).some(a=>!(a instanceof BufferAttribute)||a.count!==position.count||'isInstancedBufferAttribute' in a))continue
    const count=index?.count??position.count
    if(count<LEAST*6)continue
    const [,a,,,,b,,,,c,,,,d]=piece.matrixWorld.elements
    const deep=(v:number)=>a*position.getX(v)+b*position.getY(v)+c*position.getZ(v)+d<height
    const above:number[]=[],below:number[]=[]
    for(let i=0;i<count;i+=3){
      const corners=[0,1,2].map(k=>index?index.getX(i+k):i+k)
      ;(corners.every(deep)?below:above).push(...corners)
    }
    if(Math.min(above.length,below.length)<LEAST*3)continue
    const under=new Mesh(part(geometry,below),piece.material)
    under.name=piece.name
    under.castShadow=piece.castShadow
    under.receiveShadow=piece.receiveShadow
    under.renderOrder=piece.renderOrder
    under.layers.mask=piece.layers.mask
    // Whoever changes the finish of the piece means all of it.
    Object.defineProperty(under,'material',{get:()=>piece.material,set(){}})
    under.userData=piece.userData
    under.onBeforeRender=piece.onBeforeRender
    piece.geometry=part(geometry,above)
    piece.add(under)
    geometry.dispose()
  }
}
