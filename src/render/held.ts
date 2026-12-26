import {InstancedMesh,Line,Mesh,Points,Texture,type Material,type Object3D} from 'three'
import {canvasOf} from './drawn.js'

const isPacked=(a:object)=>!!Object.getOwnPropertyDescriptor(a,'array')?.get

// About a tenth of a millisecond of work.
const STEP=100
function* contents(scene:Object3D){
  const buffers=new Set<ArrayBufferLike>(),images=new Set<object>(),seen=new Set<Material|Texture['source']>()
  const material=(m:Material)=>{
    if(seen.has(m))return
    seen.add(m)
    for(const value of Object.values(m) as unknown[]){
      if(!(value instanceof Texture)||seen.has(value.source))continue
      seen.add(value.source)
      // Reading a drawn picture would paint it.
      const image:unknown=canvasOf(value.source)??value.image
      if(typeof image==='object'&&image!==null)images.add(image)
    }
  }
  const rest=[scene]
  for(let i=1;rest.length;i++){
    const o=rest.pop()!
    rest.push(...o.children)
    if(i%STEP===0)yield
    if(!(o instanceof Mesh||o instanceof Line||o instanceof Points))continue
    for(const a of [...Object.values(o.geometry.attributes),o.geometry.index,
      ...o instanceof InstancedMesh?[o.instanceMatrix,o.instanceColor]:[]]){
      // Reading a packed shape would unpack it, and keep it unpacked.
      const b=a&&!isPacked(a)?('data' in a?(a.data as {array:ArrayBufferView}).array:(a as {array:ArrayBufferView}).array)?.buffer:undefined
      if(b)buffers.add(b)
    }
    for(const m of [o.material].flat())if(m)material(m)
  }
  return {buffers,images}
}
function finish<T>(steps:Generator<void,T>){
  let step=steps.next()
  while(!step.done)step=steps.next()
  return step.value
}

/** Every array and picture source the scene holds, each once. */
export const contentsOf=(scene:Object3D)=>finish(contents(scene))

/** Megabytes of geometry and pictures the scene holds, and how much of
 * the pictures is still a canvas the page keeps after drawing it. A walk of the
 * whole scene in small steps, only for occasional notes. The browser keeps copies on top. */
export function* weigh(scene:Object3D){
  let mesh=0,picture=0,canvas=0
  const {buffers,images}=yield* contents(scene)
  for(const b of buffers)mesh+=b.byteLength
  for(const image of images){
    if(!('width' in image)||!('height' in image))continue
    // The maps of the land have one byte for each point.
    // Some pictures open again when somebody reads them, so ask those how much they hold.
    const bytes='held' in image?Number(image.held):'data' in image&&ArrayBuffer.isView(image.data)?image.data.byteLength:Number(image.width)*Number(image.height)*4||0
    picture+=bytes
    if('getContext' in image)canvas+=bytes
  }
  return {mesh:Math.round(mesh/1e6),picture:Math.round(picture/1e6),canvas:Math.round(canvas/1e6)}
}

export const heldBy=(scene:Object3D)=>finish(weigh(scene))
