import {DirectionalLight,Frustum,MathUtils,Matrix4,SkinnedMesh,Vector3,type Camera,type Mesh,type Object3D,type RenderTarget,type Scene,type Texture} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,dot,float,length,min,mix,normalWorldGeometry,positionWorld,smoothstep,vec3,vec4} from 'three/tsl'
import {frustumOf} from './depth.js'
import type {Display} from './gpu/display.js'
import {matrix,number,triple} from './gpu/nodes.js'
import {lightMap,passes,pictureNode} from './gpu/passes.js'
import {streetSun} from './rainlight/shaders.js'
import {portraitSun} from './levels.js'

interface PageEntry {
  near:(centre:Vector3,frustum?:Frustum)=>boolean
  receives?:(eye:Vector3)=>boolean
}
/** One patch of the street in front of the eye, shared by all the close bodies.
 * A person on its boundary still casts on somebody inside. */
const pages=new Map<Mesh,PageEntry>()
export function portraitPage(mesh:Mesh,near:(centre:Vector3,frustum?:Frustum)=>boolean,receives?:(eye:Vector3)=>boolean){
  pages.set(mesh,{near,receives})
  return ()=>pages.delete(mesh)
}

function uniforms(){
  const map=pictureNode(lightMap({}).depthTexture)
  map.mergeable=false
  return {map,clip:matrix(),strength:number(),direction:triple(),eye:triple()}
}
let patch:ReturnType<typeof uniforms>|undefined

/** What the map leaves of the `sun` at a place, looked up over `radius` metres. It fades along all six faces of the map and before the
 * detailed body changes. */
function left(place:Node<'vec3'>,n:Node<'vec3'>,radius:Node<'float'>,sun:Node<'float'>){
  const {map,clip,direction,eye}=patch??=uniforms()
  return Fn(()=>{
    const share=float(1).toVar(),near=sun.mul(smoothstep(2.4,3.5,length(place.sub(eye))).oneMinus()).toVar()
    If(near.greaterThan(0),()=>{
      const lift=mix(.004,.001,smoothstep(0,.66,dot(n,direction)))
      const at=clip.mul(vec4(place.add(n.mul(lift)).add(direction.mul(.0004)),1)).xyz.toVar()
      const rim=min(at,at.oneMinus()),edge=min(min(rim.x,rim.y),rim.z).toVar()
      If(edge.greaterThan(0),()=>{
        const wide=radius.div(portraitSun.width).toVar()
        let lit:Node<'float'>=float(0)
        for(let i=0;i<9;i++){
          const a=i*2.399963,r=Math.sqrt(i/9)
          lit=lit.add(passes(map,at.add(vec3(Math.cos(a)*r,Math.sin(a)*r,0).mul(wide))))
        }
        share.assign(mix(1,lit.div(9),smoothstep(0,.12,edge).mul(near)))
      })
    })
    return share
  })()
}

/** Only the direct light left by the buildings and trees can be intercepted. */
export function personSun(skin:Node<'float'>,direct:Node<'float'>){
  const {strength}=patch??=uniforms()
  // A little light crosses the edge of a shadow inside the skin.
  return left(positionWorld,normalWorldGeometry,mix(.003,.005,skin),strength.mul(smoothstep(.03,.35,direct)))
}
/** The share of the sun that the close bodies let through to a place in the finished picture. */
export function closeSun(place:Node<'vec3'>,n:Node<'vec3'>){
  const {strength}=patch??=uniforms()
  return left(place,n,float(.005),strength)
}

export const directSun=(day:number)=>.92*MathUtils.smoothstep(day,.23,.78)

/** Max squared change in unit sun direction (~1e-5 rad) that keeps the cached portrait shadow map. */
const SUN_EPS_SQ=1e-10

interface CasterSnap {
  mesh:Mesh
  matrix:Float64Array
  geometryId:number
  drawStart:number
  drawCount:number
  indexVersion:number
  posVersion:number
  skinVersion:number
  poseTexture:Texture|undefined
  poseVersion:number
}

function sameFloats(a:ArrayLike<number>,b:ArrayLike<number>,count:number){
  for(let i=0;i<count;i++)if(a[i]!==b[i])return false
  return true
}

function poseOf(mesh:Mesh):Texture|undefined{
  const pose=(mesh.userData as {pose?:{value?:unknown}}).pose
  return pose&&typeof pose==='object'&&pose.value&&typeof pose.value==='object'&&'version' in pose.value?pose.value as Texture:undefined
}

function attrVersion(mesh:Mesh,name:string){
  const attr=mesh.geometry.attributes[name] as {version?:number}|undefined
  return attr?.version??-1
}

export function createPeopleSun(display:Display){
  const light=new DirectionalLight(),{shadow}=light,{camera}=shadow,centre=light.target.position
  const {map,clip,strength,direction,eye}=patch??=uniforms()
  const casters:Mesh[]=[],riders:Mesh[]=[],snaps:CasterSnap[]=[]
  const frustum=new Frustum(),projScreen=new Matrix4()
  const lastCentre=new Vector3(),lastSun=new Vector3(),lastClip=new Float64Array(16)
  let target:RenderTarget|undefined,ready=false
  const half=portraitSun.width/2
  Object.assign(camera,{left:-half,right:half,top:half,bottom:-half,near:.5,far:6.5})
  display.adopt(camera)
  camera.updateProjectionMatrix()
  let day=0

  function castersUnchanged(list:readonly Mesh[]){
    if(list.length!==snaps.length)return false
    for(let i=0;i<list.length;i++){
      const mesh=list[i],snap=snaps[i]
      if(mesh!==snap.mesh||mesh instanceof SkinnedMesh)return false
      if(!sameFloats(mesh.matrixWorld.elements,snap.matrix,16))return false
      const {geometry}=mesh,{drawRange,index}=geometry
      if(geometry.id!==snap.geometryId||drawRange.start!==snap.drawStart||drawRange.count!==snap.drawCount)return false
      if((index?.version??-1)!==snap.indexVersion)return false
      if(attrVersion(mesh,'position')!==snap.posVersion||attrVersion(mesh,'skin')!==snap.skinVersion)return false
      const pose=poseOf(mesh)
      if(pose!==snap.poseTexture||(pose?.version??-1)!==snap.poseVersion)return false
    }
    return true
  }

  function snapshotCasters(list:readonly Mesh[]){
    snaps.length=0
    for(let i=0;i<list.length;i++){
      const mesh=list[i]
      if(mesh instanceof SkinnedMesh){snaps.length=0;return false}
      const {geometry}=mesh,{drawRange,index}=geometry,pose=poseOf(mesh)
      snaps.push({
        mesh,matrix:Float64Array.from(mesh.matrixWorld.elements),geometryId:geometry.id,
        drawStart:drawRange.start,drawCount:drawRange.count,indexVersion:index?.version??-1,
        posVersion:attrVersion(mesh,'position'),skinVersion:attrVersion(mesh,'skin'),
        poseTexture:pose,poseVersion:pose?.version??-1,
      })
    }
    return true
  }

  return {
    reset(){ready=false},
    prepare(view:Camera,fill:number){
      day=directSun(fill)
      if(!day){strength.value=0;ready=false}
      eye.value.setFromMatrixPosition(view.matrixWorld)
      view.getWorldDirection(centre).multiplyScalar(1.65).add(eye.value)
    },
    draw(source:DirectionalLight,world:Scene,scene:Scene,like:RenderTarget){
      strength.value=0
      if(!day){ready=false;return}
      const dir=direction.value.setFromMatrixPosition(source.matrixWorld).sub(light.position.setFromMatrixPosition(source.target.matrixWorld)).normalize()
      light.position.copy(centre).addScaledVector(dir,3.5)
      light.target.updateMatrixWorld()
      light.updateMatrixWorld()
      shadow.updateMatrices(light)
      frustumOf(frustum,projScreen.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera)
      casters.length=riders.length=0
      let anyReceiver=false
      for(const [mesh,{near,receives}] of pages){
        if(!mesh.visible)continue
        let root:Object3D=mesh
        while(root.parent&&root.visible)root=root.parent
        if(root!==world)continue
        if(!anyReceiver&&(!receives||receives(eye.value)))anyReceiver=true
        if(near(centre,frustum))casters.push(mesh)
      }
      if(!anyReceiver||!casters.length){ready=false;return}
      if(!target){
        target=like.clone()
        target.setSize(portraitSun.size,portraitSun.size)
        map.value=target.depthTexture!
        streetSun.edition.value++
        display.rebind()
        ready=false
      }
      if(ready&&centre.x===lastCentre.x&&centre.y===lastCentre.y&&centre.z===lastCentre.z&&
        dir.distanceToSquared(lastSun)<=SUN_EPS_SQ&&castersUnchanged(casters)){
        clip.value.fromArray(lastClip)
        strength.value=day
        return
      }
      clip.value.copy(shadow.matrix)
      const {children}=scene,{autoClear}=display,missed=display.missed
      scene.children=casters
      display.autoClear=true
      display.setRenderTarget(target)
      // Passengers inside a vehicle sit out the coarse street map.
      for(const mesh of casters)if(!mesh.castShadow){riders.push(mesh);mesh.castShadow=true}
      try{
        display.render(scene,camera)
        strength.value=day
      }finally{
        for(const mesh of riders)mesh.castShadow=false
        scene.children=children
        display.autoClear=autoClear
      }
      const cacheable=display.missed===missed&&snapshotCasters(casters)
      ready=cacheable
      if(cacheable){
        lastCentre.copy(centre)
        lastSun.copy(dir)
        lastClip.set(shadow.matrix.elements)
      }
    },
  }
}
