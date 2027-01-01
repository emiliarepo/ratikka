import {BatchedMesh,BufferAttribute,Color,DoubleSide,InstancedMesh,InterleavedBufferAttribute,Matrix4,Mesh,MeshBasicMaterial,SkinnedMesh,type Object3D} from 'three'
import type {Piece,Rows} from './lumps.js'

function rowsOf(a:BufferAttribute|InterleavedBufferAttribute):Rows|undefined{
  const woven=a instanceof InterleavedBufferAttribute,array=woven?a.data.array:a.array
  if(!(array instanceof Float32Array||array instanceof Int8Array||array instanceof Uint8Array||array instanceof Uint8ClampedArray||array instanceof Int16Array||array instanceof Uint16Array||array instanceof Int32Array||array instanceof Uint32Array))return
  const most=array instanceof Float32Array?1:array instanceof Int8Array?127:array instanceof Int16Array?32767:array instanceof Uint16Array?65535:array instanceof Uint32Array?4294967295:array instanceof Int32Array?2147483647:255
  // Copies, for the worker takes them away.
  return {array:array.slice(),stride:woven?a.data.stride:a.itemSize,offset:woven?a.offset:0,scale:a.normalized?1/most:1}
}

const own=new Matrix4(),tint=new Color(),base=new Color()
/** A solid mesh, ready to be sent. Nothing for one that lets light through or that only the card knows the place of. What is `housed` in a lit room
 * has no colour in the picture from above. */
export function pieceOf(o:Object3D,housed=false):Piece|undefined{
  // The card gives people their shape and place. In the buffer, the crowd at a station lies as one sheet over the streets around it.
  if(!(o instanceof Mesh)||o instanceof BatchedMesh||o instanceof SkinnedMesh||o.geometry.attributes.skin)return
  const {geometry:{index,drawRange:{start,count},attributes:{position,color}},material:m}=o,at=position&&rowsOf(position)
  if(!at||Array.isArray(m)||!m.visible||m.transparent)return
  const copies=o instanceof InstancedMesh?o.count:1,places=new Float32Array(copies*16),tints=new Float32Array(copies*3)
  base.setRGB(1,1,1)
  // What glows by itself is dark for the light of others.
  if(m instanceof MeshBasicMaterial)base.setRGB(.2,.2,.2)
  else if('color' in m&&m.color instanceof Color)base.copy(m.color)
  // Ground, kerbs and window frames get their colour in the shader, and as white as the material says they lit every wall from below.
  const bare=!housed&&'colorNode' in m&&!!m.colorNode&&!color&&!(o instanceof InstancedMesh&&o.instanceColor)&&Math.min(base.r,base.g,base.b)>.99
  for(let n=0;n<copies;n++){
    own.copy(o.matrixWorld)
    tint.copy(base)
    if(o instanceof InstancedMesh){
      own.fromArray(o.instanceMatrix.array,n*16).premultiply(o.matrixWorld)
      if(o.instanceColor)tint.setRGB(base.r*o.instanceColor.getX(n),base.g*o.instanceColor.getY(n),base.b*o.instanceColor.getZ(n))
    }
    own.toArray(places,n*16)
    tint.toArray(tints,n*3)
  }
  return {at,index:index?.array.slice(),colour:color&&!(m instanceof MeshBasicMaterial)?rowsOf(color):undefined,first:start,end:Math.min(start+count,index?.count??position.count),both:m.side===DoubleSide,places,tints,bare}
}

/** All solid meshes below `root`, ready to be sent, without what stands on its own in `apart`. */
export function piecesOf(root:Object3D,apart?:ReadonlySet<Object3D>,housed=false){
  const out:Piece[]=[]
  function visit(o:Object3D){
    if(!o.visible)return
    const piece=pieceOf(o,housed)
    if(piece)out.push(piece)
    for(const child of o.children)if(!apart?.has(child))visit(child)
  }
  visit(root)
  return out
}
