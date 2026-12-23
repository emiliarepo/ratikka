import * as T from 'three'
import {ShadowNode,type Node,type NodeBuilder,type NodeFrame} from 'three/webgpu'
import {lightShadowMatrix,normalWorldGeometry,positionWorld,reference,vec4} from 'three/tsl'
import type {Display} from './gpu/display.js'

/** One draw for the many small casters of a vehicle. The parts keep their own
 * places, so doors still open. Skips whatever cannot share a depth material. */
export function joinCasters(group:T.Object3D){
  const parts:T.Mesh[]=[],wholes:T.Mesh[]=[]
  group.traverse(o=>{
    if(!(o instanceof T.Mesh)||!o.castShadow||o instanceof T.InstancedMesh||o instanceof T.SkinnedMesh||!(o.material instanceof T.Material))return
    const {side,transparent,alphaTest}=o.material
    if(side!==T.DoubleSide||transparent||alphaTest)return
    // Its parts cast for it, and can move.
    if(o.userData.joined)wholes.push(o)
    else parts.push(o)
  })
  if(parts.length<2)return
  // Parts of a body can share their buffers. Take only what each draws.
  const shapes=parts.map(({geometry:{index,drawRange,attributes:{position:p}}})=>{
    const {start}=drawRange,end=Math.min(start+drawRange.count,index?.count??p.count)
    const order=new Uint32Array(end-start),own=new Map<number,number>(),place:number[]=[]
    for(let i=start;i<end;i++){
      const from=index?index.getX(i):i
      let to=own.get(from)
      if(to===undefined){
        own.set(from,to=own.size)
        place.push(p.getX(from),p.getY(from),p.getZ(from))
      }
      order[i-start]=to
    }
    return new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(place,3)).setIndex(new T.BufferAttribute(order,1))
  })
  const sum=(size:(g:T.BufferGeometry)=>number)=>shapes.reduce((n,g)=>n+size(g),0)
  const mesh=new T.BatchedMesh(parts.length,sum(g=>g.attributes.position.count),sum(g=>g.index!.count),new T.MeshBasicMaterial({side:T.DoubleSide}))
  mesh.name='Joined shadow casters'
  mesh.castShadow=true
  mesh.frustumCulled=mesh.perObjectFrustumCulled=mesh.sortObjects=false
  const ids=shapes.map(g=>mesh.addInstance(mesh.addGeometry(g)))
  for(const part of [...parts,...wholes])part.castShadow=false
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
    dispose(){
      mesh.dispose()
      mesh.material.dispose()
    },
  }
}

/** What Three's node leaves out of its types. */
interface Drawing extends NodeFrame {renderer:Display;scene:T.Scene;camera:T.Camera}
declare module 'three/webgpu' {
  interface ShadowNode {
    shadow:T.DirectionalLightShadow
    shadowMap:T.RenderTarget|null
    setupRenderTarget(shadow:T.LightShadow,builder:NodeBuilder):{shadowMap:T.RenderTarget;depthTexture:T.DepthTexture}
    updateShadow(frame:NodeFrame):void
    renderShadow(frame:NodeFrame):void
    setupShadowCoord(builder:NodeBuilder,place:Node):Node
  }
}

/** The sun map in two layers. What stands still is drawn now and then into a
 * map of its own. Every frame that map is copied and everything that moves is
 * drawn on top, so a moving body never looks up the shadow of an earlier pose.
 * Both layers keep the sun camera of the last still drawing. `showAll` brings back
 * what only the picture leaves out. */
class LayeredShadow extends ShadowNode {
  due=true
  private readonly casters=new T.Scene()
  private still:T.RenderTarget|undefined
  private drawnIn:unknown
  constructor(private readonly display:Display,private readonly sun:T.DirectionalLight,
    /** Roots of all that moves, and the joined casters to draw for them. */
    private readonly actors:()=>{roots:T.Object3D[];joined:T.Object3D[]},private readonly showAll:()=>void){
    super(sun,sun.shadow)
    this.casters.matrixWorldAutoUpdate=false
  }
  /** Only the depth is ever read. The picture that has to come along with it
   * takes a quarter of the memory in one channel. */
  override setupRenderTarget(shadow:T.LightShadow,builder:NodeBuilder){
    const made=super.setupRenderTarget(shadow,builder)
    made.shadowMap.texture.format=T.RedFormat
    return made
  }
  /** Three moves the lookup along the normal of the pixel, which bends with a
   * pattern and turns around on the back of a sheet. Shadows then flicker on moving
   * walls. This is the normal of the surface itself. */
  override setupShadowCoord(builder:NodeBuilder){
    const off=normalWorldGeometry.mul(reference('normalBias','float',this.shadow))
    return super.setupShadowCoord(builder,lightShadowMatrix(this.sun).mul(vec4(positionWorld.add(off),1)))
  }
  /** Three asks once for every lit material of a pass. */
  override updateBefore(frame:Drawing){
    const {shadowMap}=this.display
    // The map belongs to the light, so the first pass of a frame draws it for all.
    if(this.display.preparing||!shadowMap.autoUpdate&&!shadowMap.needsUpdate||frame.frameId===this.drawnIn||!this.shadowMap)return undefined
    this.drawnIn=frame.frameId
    this.updateShadow(frame)
    return undefined
  }
  /** Called with the depth material, the map and a clean renderer state set. */
  override renderShadow({renderer,scene}:Drawing){
    const {shadow,shadowMap:live}=this,{width,height}=shadow.mapSize
    if(!live?.depthTexture)return
    this.showAll()
    const {roots,joined}=this.actors(),{camera}=shadow
    let {still}=this
    if(!still||still.width!==width||live.width!==width){
      live.setSize(width,height)
      this.display.rebind()
      still?.dispose()
      this.still=still=live.clone()
      this.due=true
    }
    if(this.due){
      this.due=false
      shadow.updateMatrices(this.sun)
      for(const root of roots)root.visible=false
      try{
        renderer.setRenderTarget(still)
        renderer.render(scene,camera)
      }finally{for(const root of roots)root.visible=true}
      // The first pass over a new map also allocates it.
      renderer.setRenderTarget(live)
      renderer.render(this.casters,camera)
    }
    renderer.copyTextureToTexture(still.depthTexture!,live.depthTexture)
    this.casters.children=[...roots,...joined]
    this.casters.overrideMaterial=scene.overrideMaterial
    renderer.setRenderTarget(live)
    renderer.autoClear=false
    try{if(this.casters.children.length)renderer.render(this.casters,camera)}
    finally{this.casters.children=[]}
  }
  /** Three drops the shadow whenever it builds a shader without one, as at night.
   * Shaders from before would then read a destroyed map in the morning, so the
   * map stays for as long as the page does. */
  override dispose(){}
}

export function createShadows(display:Display,sun:T.DirectionalLight,showAll=()=>{}){
  /** Roots of everything that can move and cast a shadow. */
  const moving=new Set<T.Object3D>()
  const joined=new Map<T.Object3D,NonNullable<ReturnType<typeof joinCasters>>>()
  const shown=(o:T.Object3D|null):boolean=>!o||o.visible&&shown(o.parent)
  const node=new LayeredShadow(display,sun,()=>{
    const meshes:T.Object3D[]=[]
    for(const [group,cast] of joined)if(shown(group)){
      cast.follow()
      meshes.push(cast.mesh)
    }
    return {roots:[...moving].filter(shown),joined:meshes}
  },showAll)
  Object.assign(sun.shadow,{shadowNode:node})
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
    refresh(){node.due=true},
  }
}
