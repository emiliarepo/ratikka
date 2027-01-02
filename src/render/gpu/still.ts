import {InstancedMesh,Line,Mesh,Object3D,Points,Sphere,StaticDrawUsage,Vector3,type BufferGeometry,type Material,type Scene} from 'three'

const staticSubtrees=new WeakSet<Object3D>()
const staticBounds=new WeakMap<Object3D,Sphere>()
const noShadowSubtrees=new WeakSet<Object3D>()
const staticEntries=new WeakMap<Object3D,readonly StaticEntry[]>()
const staticDrawables=new WeakSet<Object3D>()
const staticLayers=new WeakMap<Object3D,StaticLayer>()
const frozenOwners=new WeakMap<Object3D,Set<Object3D>>()
const watchedNodes=new WeakSet<Object3D>()
const scratch=new Sphere()
const centerScratch=new Vector3()
const CELL=128
const MAX_CELL_RADIUS=128

const meshIntersects=Mesh.prototype.intersectsFrustum
const objectIntersects=Object3D.prototype.intersectsFrustum

export type StaticDrawable=Object3D&{
  geometry:BufferGeometry
  material:Material|Material[]
  isMesh?:boolean
  isLine?:boolean
  isPoints?:boolean
}

export interface StaticEntry {
  readonly object:StaticDrawable
  readonly cx:number
  readonly cy:number
  readonly cz:number
  readonly r:number
  readonly zx:number
  readonly zy:number
  readonly zz:number
  readonly groupOrder:number|null
  readonly ancestors:readonly Object3D[]|null
  readonly frustumCulled:boolean
  readonly customIntersects:boolean
}

export interface StaticCell {
  readonly cx:number
  readonly cy:number
  readonly cz:number
  readonly r:number
  readonly entries:readonly StaticEntry[]
}

export interface StaticLayer {
  dirty:boolean
  version:number
  childCount:number
  dynamic:Object3D[]
  cells:StaticCell[]
  unbounded:StaticEntry[]
}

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
/** Flat spatial index for a static container whose children are mostly frozen subtrees. */
export const staticLayerOf=(o:Object3D)=>staticLayers.get(o)
/** True when no descendant of this static container can cast a shadow. */
export const isNoShadowSubtree=(o:Object3D)=>noShadowSubtrees.has(o)
/** True when this drawable belongs to a frozen static subtree that never moves. */
export const isStaticDrawable=(o:Object3D)=>staticDrawables.has(o)
/** Mark a container whose descendants never cast shadows (such as terrain or surface rails). */
export function markNoShadowSubtree(root:Object3D){noShadowSubtrees.add(root)}

/** Mark a static container group (such as a city or track layer) so frozen
 * children skip per-frame matrix traversal and are indexed into a flat spatial
 * list for fast visibility culling. */
export function markStaticLayer(group:Object3D){
  if(staticLayers.has(group))return
  group.matrixAutoUpdate=false
  const layer:StaticLayer={dirty:true,version:0,childCount:-1,dynamic:[],cells:[],unbounded:[]}
  staticLayers.set(group,layer)
  const {add,remove}=group
  group.add=function(...objects:Object3D[]){
    layer.dirty=true
    return add.apply(this,objects)
  }
  group.remove=function(...objects:Object3D[]){
    layer.dirty=true
    return remove.apply(this,objects)
  }
}

function watchFrozenNode(o:Object3D,root:Object3D){
  let owners=frozenOwners.get(o)
  if(!owners)frozenOwners.set(o,owners=new Set())
  owners.add(root)
  if(watchedNodes.has(o))return
  watchedNodes.add(o)
  const {add,remove}=o
  const invalidate=()=>{
    const list=frozenOwners.get(o)
    if(!list)return
    for(const r of list){
      const prev=staticEntries.get(r)
      if(prev)for(let i=0;i<prev.length;i++)staticDrawables.delete(prev[i].object)
      staticSubtrees.delete(r)
      staticBounds.delete(r)
      staticEntries.delete(r)
      noShadowSubtrees.delete(r)
      for(let p:Object3D|null=r.parent;p;p=p.parent){
        const layer=staticLayers.get(p)
        if(layer)layer.dirty=true
      }
    }
  }
  o.add=function(...objects:Object3D[]){
    const result=add.apply(this,objects)
    invalidate()
    return result
  }
  o.remove=function(...objects:Object3D[]){
    const result=remove.apply(this,objects)
    invalidate()
    return result
  }
}

/** Freeze a subtree whose transforms and children never change once built.
 * `updateVisibleOnly` skips recursing into it unless an ancestor moves or a
 * forced update runs, and `FilteringPipeline` culls frozen containers by their
 * combined world bounding sphere and shadow-caster summary. */
export function freezeStaticSubtree(root:Object3D,options?:{dynamicShadow?:boolean}){
  root.parent?.updateWorldMatrix(true,false)
  root.updateMatrixWorld(true)
  let cullable=root.children.length>0,hasShadow=false,union:Sphere|undefined,flattenable=true
  const entries:StaticEntry[]=[]
  const walk=(o:Object3D,groupOrder:number|null,ancestors:readonly Object3D[]|null)=>{
    o.matrixAutoUpdate=false
    watchFrozenNode(o,root)
    if(o.castShadow)hasShadow=true
    const any=o as Object3D&{
      isLight?:boolean;isLOD?:boolean;isBundleGroup?:boolean;isSprite?:boolean
      isSkinnedMesh?:boolean;isClippingGroup?:boolean;isLineLoop?:boolean;isGroup?:boolean
    }
    if(any.isLight)hasShadow=true
    if(any.isLight||any.isLOD||any.isBundleGroup||any.isSprite||any.isSkinnedMesh||any.isClippingGroup||any.isLineLoop){
      cullable=false
      flattenable=false
      return
    }
    if(o.updateMatrixWorld!==Object3D.prototype.updateMatrixWorld)flattenable=false
    if(any.isGroup){
      if(o.renderOrder!==0&&o.layers.mask!==1)flattenable=false
      groupOrder=o.renderOrder
    }
    if(o instanceof Mesh||o instanceof Line||o instanceof Points){
      if(o instanceof InstancedMesh&&o.instanceMatrix.usage!==StaticDrawUsage)flattenable=false
      const sphere=worldSphere(o as Bounded)
      if(!o.frustumCulled||sphere===undefined)cullable=false
      else if(sphere){
        if(!union)union=sphere.clone()
        else union.union(sphere)
      }
      if(flattenable){
        const drawable=o as unknown as StaticDrawable
        if(drawable.geometry.boundingSphere===null)drawable.geometry.computeBoundingSphere()
        const geoSphere=drawable.geometry.boundingSphere
        if(geoSphere)centerScratch.copy(geoSphere.center).applyMatrix4(o.matrixWorld)
        else centerScratch.setFromMatrixPosition(o.matrixWorld)
        const bounded=o.frustumCulled&&sphere!==undefined&&sphere!==null
        entries.push({
          object:drawable,
          cx:bounded?sphere.center.x:centerScratch.x,
          cy:bounded?sphere.center.y:centerScratch.y,
          cz:bounded?sphere.center.z:centerScratch.z,
          r:bounded?sphere.radius:Infinity,
          zx:centerScratch.x,
          zy:centerScratch.y,
          zz:centerScratch.z,
          groupOrder,
          ancestors,
          frustumCulled:o.frustumCulled,
          customIntersects:o.intersectsFrustum!==meshIntersects&&o.intersectsFrustum!==objectIntersects,
        })
      }
    }
    const {children}=o
    if(!children.length)return
    const nextAncestors=ancestors?[...ancestors,o]:[o]
    for(let i=0;i<children.length;i++)walk(children[i],groupOrder,nextAncestors)
  }
  walk(root,null,null)
  staticSubtrees.add(root)
  if(cullable&&union){
    union.radius+=1e-3
    staticBounds.set(root,union)
  }else staticBounds.delete(root)
  if(flattenable){
    staticEntries.set(root,entries)
    for(let i=0;i<entries.length;i++)staticDrawables.add(entries[i].object)
  }else staticEntries.delete(root)
  if(!options?.dynamicShadow&&root.children.length>0&&!hasShadow)noShadowSubtrees.add(root)
  else noShadowSubtrees.delete(root)
  const parentLayer=root.parent&&staticLayers.get(root.parent)
  if(parentLayer)parentLayer.dirty=true
}

/** Rebuild the flat spatial index of a marked static layer from its current children. */
export function syncStaticLayer(group:Object3D){
  const layer=staticLayers.get(group)
  if(!layer)return layer
  const {children}=group
  if(!layer.dirty&&layer.childCount===children.length)return layer
  const dynamic:Object3D[]=[]
  const unbounded:StaticEntry[]=[]
  const buckets=new Map<string,{entries:StaticEntry[];sphere:Sphere|null}>()
  for(let i=0;i<children.length;i++){
    const child=children[i]
    const list=staticEntries.get(child)
    if(!list){
      dynamic.push(child)
      continue
    }
    for(let j=0;j<list.length;j++){
      const entry=list[j]
      if(!entry.frustumCulled||!Number.isFinite(entry.r)||entry.r>MAX_CELL_RADIUS){
        unbounded.push(entry)
        continue
      }
      const key=Math.floor(entry.cx/CELL)+' '+Math.floor(entry.cz/CELL)
      let bucket=buckets.get(key)
      if(!bucket){
        bucket={entries:[],sphere:null}
        buckets.set(key,bucket)
      }
      bucket.entries.push(entry)
      scratch.center.set(entry.cx,entry.cy,entry.cz)
      scratch.radius=entry.r
      if(!bucket.sphere)bucket.sphere=scratch.clone()
      else bucket.sphere.union(scratch)
    }
  }
  const cells:StaticCell[]=[]
  for(const {entries,sphere} of buckets.values()){
    if(!sphere)continue
    cells.push({cx:sphere.center.x,cy:sphere.center.y,cz:sphere.center.z,r:sphere.radius+1e-3,entries})
  }
  layer.dynamic=dynamic
  layer.cells=cells
  layer.unbounded=unbounded
  layer.childCount=children.length
  layer.dirty=false
  layer.version++
  return layer
}

const defaultUpdateMatrixWorld=Object3D.prototype.updateMatrixWorld

function update(o:Object3D,force:boolean){
  if(o.updateMatrixWorld!==defaultUpdateMatrixWorld)return o.updateMatrixWorld(force)
  if(!o.visible){
    // Hand a moved parent's update on to the next visible frame.
    if(force)o.matrixWorldNeedsUpdate=true
    return
  }
  if(o.matrixAutoUpdate)o.updateMatrix()
  const {children}=o
  if(o.matrixWorldNeedsUpdate||force){
    if(o.matrixWorldAutoUpdate){
      if(o.parent)o.matrixWorld.multiplyMatrices(o.parent.matrixWorld,o.matrix)
      else o.matrixWorld.copy(o.matrix)
    }
    o.matrixWorldNeedsUpdate=false
    if(staticSubtrees.has(o)){
      const prev=staticEntries.get(o)
      if(prev)for(let i=0;i<prev.length;i++)staticDrawables.delete(prev[i].object)
      staticBounds.delete(o)
      staticEntries.delete(o)
    }
    const layer=staticLayers.get(o)
    if(layer)layer.dirty=true
    if(!children.length)return
    for(let i=0;i<children.length;i++)update(children[i],true)
    return
  }
  if(!children.length)return
  if(staticSubtrees.has(o))return
  const layer=staticLayers.get(o)
  if(layer){
    if(layer.dirty||layer.childCount!==children.length)syncStaticLayer(o)
    const {dynamic}=layer
    for(let i=0;i<dynamic.length;i++){
      const child=dynamic[i]
      if(child.visible||child.updateMatrixWorld!==defaultUpdateMatrixWorld)update(child,false)
    }
    return
  }
  for(let i=0;i<children.length;i++){
    const child=children[i]
    if(child.visible||child.updateMatrixWorld!==defaultUpdateMatrixWorld)update(child,false)
  }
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
    const {children}=scene
    for(let i=0;i<children.length;i++)update(children[i],force)
  }
}
