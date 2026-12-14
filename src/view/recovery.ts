import {InstancedMesh,Material,Mesh,Points,Line,Texture,type Object3D} from 'three'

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
