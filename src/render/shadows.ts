import * as T from 'three'

const depthMap=(size:number,name:string)=>{
  const depth=new T.DepthTexture(size,size,T.UnsignedIntType)
  depth.name=name
  depth.compareFunction=T.LessEqualCompare
  depth.minFilter=depth.magFilter=T.LinearFilter
  // Only the depth is read. One colour byte is the least a target can have.
  const map=new T.WebGLRenderTarget(size,size,{format:T.RedFormat,depthTexture:depth})
  map.texture.name=name
  return map
}

/** One draw for the many small casters of a vehicle. The parts keep their own
 * places, so doors still open. Skips whatever cannot share a depth material. */
function joinCasters(group:T.Object3D){
  const parts:T.Mesh[]=[]
  group.traverse(o=>{
    if(!(o instanceof T.Mesh)||!o.castShadow||o instanceof T.InstancedMesh||o instanceof T.SkinnedMesh||!(o.material instanceof T.Material))return
    const {side,transparent,alphaTest}=o.material
    if(side===T.DoubleSide&&!transparent&&!alphaTest)parts.push(o)
  })
  if(parts.length<2)return
  const shapes=parts.map(({geometry:{index,attributes:{position:p}}})=>{
    const place=new Float32Array(p.count*3),order=new Uint32Array(index?.count??p.count)
    for(let i=0;i<p.count;i++){
      place[i*3]=p.getX(i)
      place[i*3+1]=p.getY(i)
      place[i*3+2]=p.getZ(i)
    }
    for(let i=0;i<order.length;i++)order[i]=index?index.getX(i):i
    return new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(place,3)).setIndex(new T.BufferAttribute(order,1))
  })
  const sum=(size:(g:T.BufferGeometry)=>number)=>shapes.reduce((n,g)=>n+size(g),0)
  const mesh=new T.BatchedMesh(parts.length,sum(g=>g.attributes.position.count),sum(g=>g.index!.count),new T.MeshBasicMaterial({side:T.DoubleSide}))
  mesh.name='Joined shadow casters'
  mesh.castShadow=true
  mesh.frustumCulled=mesh.perObjectFrustumCulled=mesh.sortObjects=false
  const ids=shapes.map(g=>mesh.addInstance(mesh.addGeometry(g)))
  for(const part of parts)part.castShadow=false
  const home=new T.Matrix4(),at=new T.Matrix4()
  const within=(o:T.Object3D|null):boolean=>!o||o===group||o.visible&&within(o.parent)
  return {
    mesh,
    /** Near one part, so that single precision holds far out on the map. */
    follow(){
      mesh.matrixWorld.copy(parts[0].matrixWorld)
      home.copy(mesh.matrixWorld).invert()
      for(let i=0;i<parts.length;i++){
        mesh.setMatrixAt(ids[i],at.multiplyMatrices(home,parts[i].matrixWorld))
        mesh.setVisibleAt(ids[i],within(parts[i]))
      }
    },
    /** Let go of a lost context. This resizing also makes the batch's own textures anew.
     * They stay empty until a part appears or goes, which the next follow puts right. */
    release(){
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh.setInstanceCount(mesh.maxInstanceCount)
      mesh.setVisibleAt(ids[0],!mesh.getVisibleAt(ids[0]))
    },
    dispose(){
      mesh.dispose()
      mesh.material.dispose()
    },
  }
}

/** The sun map in two layers. What stands still is drawn now and then into a
 * map of its own. Every frame that map is copied and everything that moves is
 * drawn on top, so a moving body never looks up the shadow of an earlier pose.
 * Both layers keep the sun camera of the last still drawing. */
export function createShadows(renderer:T.WebGLRenderer,sun:T.DirectionalLight){
  /** Roots of everything that can move and cast a shadow. */
  const moving=new Set<T.Object3D>()
  const still=new T.DirectionalLight(),movers=new T.DirectionalLight(),live=sun.shadow
  still.shadow.camera.copy(live.camera)
  movers.shadow=live
  const joined=new Map<T.Object3D,NonNullable<ReturnType<typeof joinCasters>>>()
  const casters=new T.Scene()
  let map=renderer.shadowMap,render=map.render
  let due=true
  const shown=(o:T.Object3D|null):boolean=>!o||o.visible&&shown(o.parent)
  function prepare(){
    const {x:size}=live.mapSize
    if(live.map?.width===size)return
    still.shadow.map?.dispose()
    live.map?.dispose()
    still.shadow.mapSize.copy(live.mapSize)
    still.shadow.map=depthMap(size,'Still shadows')
    live.map=depthMap(size,'Sun shadows')
    due=true
  }
  // Shadow maps stay as they are when the city is drawn with reversed depth.
  const unreversed:typeof render=(lights,scene,camera)=>{
    const {depth}=renderer.state.buffers,back=depth.getReversed()
    if(back)depth.setReversed(false)
    try{draw(lights,scene,camera)}
    finally{if(back)depth.setReversed(true)}
  }
  function attach(){
    map=renderer.shadowMap
    render=map.render
    map.render=unreversed
  }
  const draw:typeof render=(lights,scene,camera)=>{
    if(!lights.includes(sun)||!map.enabled||!map.autoUpdate&&!map.needsUpdate)return render.call(map,lights,scene,camera)
    const {autoUpdate}=map,{clear}=renderer,roots=[...moving].filter(shown)
    map.autoUpdate=true
    try{
      prepare()
      // A restored context starts with empty maps.
      if(due||!renderer.properties.has(still.shadow.map!)){
        for(const light of [still,movers]){
          light.position.copy(sun.position)
          light.target.position.copy(sun.target.position)
          light.updateMatrixWorld()
          light.target.updateMatrixWorld()
        }
        for(const root of roots)root.visible=false
        try{render.call(map,[still],scene,camera)}
        finally{for(const root of roots)root.visible=true}
        // The first pass over a new map also allocates it.
        if(!renderer.properties.has(live.map!))render.call(map,[movers],casters,camera)
        due=false
      }
      renderer.copyTextureToTexture(still.shadow.map!.depthTexture!,live.map!.depthTexture!)
      casters.children=roots
      for(const [group,cast] of joined)if(shown(group)){
        cast.follow()
        casters.children.push(cast.mesh)
      }
      renderer.clear=()=>{}
      render.call(map,[movers],casters,camera)
    }finally{
      renderer.clear=clear
      casters.children=[]
      map.autoUpdate=autoUpdate
    }
  }
  attach()
  // Three makes a new shadow renderer for a restored context, which cannot delete what the old one made.
  renderer.domElement.addEventListener('webglcontextrestored',attach)
  renderer.domElement.addEventListener('webglcontextlost',()=>{
    still.shadow.map?.dispose()
    still.shadow.map=null
    for(const cast of joined.values())cast.release()
  })
  return {
    moving,
    /** Draw the casters of one vehicle together. Returns how to let go of it. */
    join(group:T.Object3D){
      const cast=joinCasters(group)
      if(cast)joined.set(group,cast)
      return ()=>{
        joined.delete(group)
        cast?.dispose()
      }
    },
    /** Draw what stands still again in the next frame that has shadows. */
    refresh(){due=true},
  }
}
