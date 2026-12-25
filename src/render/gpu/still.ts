import {Line,Mesh,Object3D,Points,Sphere,type BufferGeometry,type Scene} from 'three'

const staticSubtrees=new WeakSet<Object3D>()
const staticBounds=new WeakMap<Object3D,Sphere>()
const noShadowSubtrees=new WeakSet<Object3D>()
const scratch=new Sphere()

type Bounded=Object3D&{boundingSphere?:Sphere|null;computeBoundingSphere?():void;geometry?:BufferGeometry}

function worldSphere(o:Bounded){
  let local:Sphere|null|undefined
  if(o.boundingSphere!==undefined){
    if(o.boundingSphere===null)o.computeBoundingSphere?.()
    local=o.boundingSphere
  }else if(o.geometry){
    if(o.geometry.boundingSphere===null)o.geometry.computeBoundingSphere()
    local=o.geometry.boundingSphere
  }
  if(!local||local.isEmpty())return null
  scratch.copy(local).applyMatrix4(o.matrixWorld)
  const {center,radius}=scratch
  if(!Number.isFinite(radius)||!Number.isFinite(center.x)||!Number.isFinite(center.y)||!Number.isFinite(center.z))return undefined
  return scratch
}

/** World bounding sphere enclosing all descendants of a frozen static container, when every child is safely frustum-culled. */
export const staticBoundsOf=(o:Object3D)=>staticBounds.get(o)
/** True when no descendant of this static container can cast a shadow. */
export const isNoShadowSubtree=(o:Object3D)=>noShadowSubtrees.has(o)
/** Mark a container whose descendants never cast shadows (such as terrain or surface rails). */
export function markNoShadowSubtree(root:Object3D){noShadowSubtrees.add(root)}

/** Freeze a subtree whose transforms and children never change once built.
 * `updateVisibleOnly` skips recursing into it unless an ancestor moves or a
 * forced update runs, and `FilteringPipeline` culls frozen containers by their
 * combined world bounding sphere and shadow-caster summary. */
export function freezeStaticSubtree(root:Object3D){
  root.parent?.updateWorldMatrix(true,false)
  root.updateMatrixWorld(true)
  let cullable=root.children.length>0,hasShadow=false,union:Sphere|undefined
  root.traverse(o=>{
    o.matrixAutoUpdate=false
    if(o.castShadow)hasShadow=true
    const any=o as Object3D&{isLight?:boolean;isLOD?:boolean;isBundleGroup?:boolean;isSprite?:boolean;isSkinnedMesh?:boolean}
    if(any.isLight)hasShadow=true
    if(!cullable)return
    if(any.isLight||any.isLOD||any.isBundleGroup||any.isSprite||any.isSkinnedMesh){cullable=false;return}
    if(o instanceof Mesh||o instanceof Line||o instanceof Points){
      if(!o.frustumCulled){cullable=false;return}
      const sphere=worldSphere(o as Bounded)
      if(sphere===undefined){cullable=false;return}
      if(sphere){
        if(!union)union=sphere.clone()
        else union.union(sphere)
      }
    }
  })
  staticSubtrees.add(root)
  if(cullable&&union){
    union.radius+=1e-3
    staticBounds.set(root,union)
  }else staticBounds.delete(root)
  if(root.children.length>0&&!hasShadow)noShadowSubtrees.add(root)
  else noShadowSubtrees.delete(root)
}

function update(o:Object3D,force:boolean){
  if(o.updateMatrixWorld!==Object3D.prototype.updateMatrixWorld)return o.updateMatrixWorld(force)
  if(!o.visible){
    // Hand a moved parent's update on to the next visible frame.
    if(force)o.matrixWorldNeedsUpdate=true
    return
  }
  if(o.matrixAutoUpdate)o.updateMatrix()
  if(o.matrixWorldNeedsUpdate||force){
    if(o.matrixWorldAutoUpdate){
      if(o.parent)o.matrixWorld.multiplyMatrices(o.parent.matrixWorld,o.matrix)
      else o.matrixWorld.copy(o.matrix)
    }
    o.matrixWorldNeedsUpdate=false
    if(staticSubtrees.has(o))staticBounds.delete(o)
    force=true
  }else if(staticSubtrees.has(o))return
  for(const child of o.children)update(child,force)
}

/** Three walks the whole city before each pass, including models it then
 * skips. Leave hidden branches alone until they are shown again. */
export function updateVisibleOnly(scene:Scene){
  scene.updateMatrixWorld=(force=false)=>{
    if(scene.matrixAutoUpdate)scene.updateMatrix()
    if(scene.matrixWorldNeedsUpdate||force){
      scene.matrixWorld.copy(scene.matrix)
      scene.matrixWorldNeedsUpdate=false
      force=true
    }
    for(const child of scene.children)update(child,force)
  }
}
