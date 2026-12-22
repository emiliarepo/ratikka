import {InstancedMesh,Material,Mesh,Points,Line,Texture,type Object3D,type WebGLRenderer} from 'three'
import {contentsOf} from './held.js'

// During a context interruption WebGL ignores deletes. Release the old
// renderer's object listeners now, before a fresh context owns new buffers.
// Retain JS attributes, texture images, the scene graph and simulation.
export function releaseGraphics(scene:Object3D){
  const textures=new Set<Texture>(),materials=new Set<Material>()
  const geometries=new Set<Mesh['geometry']>()
  function remember(material:Material){
    if(materials.has(material))return
    materials.add(material)
    const props:unknown[]=Object.values(material)
    for(const value of props){
      if(value instanceof Texture&&!value.isRenderTargetTexture)textures.add(value)
    }
  }
  scene.traverse(object=>{
    if(object instanceof InstancedMesh)object.dispose()
    if(object instanceof Mesh||object instanceof Line||object instanceof Points){
      geometries.add(object.geometry)
      if(Array.isArray(object.material))object.material.forEach(remember)
      else remember(object.material)
    }
  })
  for(const geometry of geometries)geometry.dispose()
  for(const texture of textures)texture.dispose()
  for(const material of materials)material.dispose()
}

/** Give the memory of this page back as it closes. Nothing here works
 * afterwards. A reloaded page starts in the same process, while the browser
 * collects the old one whenever it likes. */
export function releasePage(display:Pick<WebGLRenderer,'dispose'|'forceContextLoss'>&{getContext():Pick<WebGL2RenderingContext,'flush'>},scene:Object3D){
  // Delete one by one. A lost context keeps its memory until it is collected.
  releaseGraphics(scene)
  display.dispose()
  display.getContext().flush()
  display.forceContextLoss()
  const {buffers,images}=contentsOf(scene)
  for(const image of images){
    if('getContext' in image&&'width' in image&&'height' in image)image.width=image.height=0
    else if('close' in image&&typeof image.close==='function')image.close()
    else if('data' in image&&ArrayBuffer.isView(image.data))buffers.add(image.data.buffer)
  }
  for(const buffer of buffers)try{
    if(buffer instanceof ArrayBuffer)(buffer as ArrayBuffer&{transfer?(size:number):ArrayBuffer}).transfer?.(0)
  }catch{/* WebAssembly keeps its own. */}
}
