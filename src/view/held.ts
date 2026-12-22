import {InstancedMesh,Line,Mesh,Points,Texture,type Material,type Object3D} from 'three'
import {canvasOf} from './drawn.js'

const isPacked=(a:object)=>!!Object.getOwnPropertyDescriptor(a,'array')?.get

/** Megabytes of geometry and pictures the scene holds, and how much of
 * the pictures is still a canvas the page keeps after drawing it. A walk of the
 * whole scene, so only for occasional notes. The browser keeps copies on top. */
export function heldBy(scene:Object3D){
  const seen=new Set<unknown>()
  let mesh=0,picture=0,canvas=0
  const buffer=(b:ArrayBufferLike|undefined)=>{if(b&&!seen.has(b)){seen.add(b);mesh+=b.byteLength}}
  const material=(m:Material)=>{
    if(seen.has(m))return
    seen.add(m)
    for(const value of Object.values(m) as unknown[]){
      if(!(value instanceof Texture)||seen.has(value.source))continue
      seen.add(value.source)
      // Reading a drawn picture would paint it.
      const image:unknown=canvasOf(value.source)??value.image
      if(typeof image!=='object'||image===null||!('width' in image)||!('height' in image))continue
      const bytes=Number(image.width)*Number(image.height)*4||0
      picture+=bytes
      if('getContext' in image)canvas+=bytes
    }
  }
  scene.traverse(o=>{
    if(!(o instanceof Mesh||o instanceof Line||o instanceof Points))return
    for(const a of [...Object.values(o.geometry.attributes),o.geometry.index,
      ...o instanceof InstancedMesh?[o.instanceMatrix,o.instanceColor]:[]]){
      // Reading a packed shape would unpack it, and keep it unpacked.
      if(a&&!isPacked(a))buffer(('data' in a?(a.data as {array:ArrayBufferView}).array:(a as {array:ArrayBufferView}).array)?.buffer)
    }
    for(const m of [o.material].flat())if(m)material(m)
  })
  return {mesh:Math.round(mesh/1e6),picture:Math.round(picture/1e6),canvas:Math.round(canvas/1e6)}
}
