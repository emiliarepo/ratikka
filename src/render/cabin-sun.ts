import {BatchedMesh,DirectionalLight,InstancedMesh,Material,Matrix4,Mesh,SkinnedMesh,Vector3,type Object3D,type RenderTarget,type Scene,type Texture} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,cos,dot,float,interleavedGradientNoise,ivec2,max,min,mix,screenCoordinate,select,sin,smoothstep,step,vec2,vec4} from 'three/tsl'
import type {Display} from './gpu/display.js'
import {matrix,number,triple} from './gpu/nodes.js'
import {lightMap,passes,pictureNode} from './gpu/passes.js'
import {streetSun,tones} from './rainlight/shaders.js'

type V3=Node<'vec3'>

/** The car that the eye sits in: the part of it around the eye, half its width and its height in metres, and who rides in it. */
export interface Cabin {car:Object3D;body:Object3D;half:number;height:number;eye:Vector3;riders:Object3D;/** What swings or rolls in it. */loose?:readonly Object3D[]}

/** Points of the map along the car and across it, and metres of the car on both sides of the eye. */
const WIDE=4096,HIGH=1024,AROUND=10
/** Metres of soft edge for each metre from what throws the shadow: half the width of the sun. */
const DISC=.00465
/** Metres that a lit face is lifted off itself, and one that the sun only grazes. A round edge is made of flat strips, which would
 * shade each other in a row of teeth. */
const LIFT=.007,GRAZED=.024
/** The narrowest soft edge in metres to each side. Below the width of a point, the slanting edge of a seat shows the steps of the map. */
const NARROW=.0065

/** The map of what the sun reaches in the player's own car, five millimetres to a point. The one of the street has a point every
 * four centimetres, too few for a hand on a pole. */
const inside={map:pictureNode(lightMap({}).depthTexture),clip:matrix(),known:number(),metre:triple()}
inside.map.mergeable=false

/** The share of the sun that seats, poles, window frames and riders of the player's own car leave to a face which looks towards it.
 * 1 further along the car and in every other car. */
export const cabinSun=(world:V3,face:V3)=>Fn(()=>{
  const share=float(1).toVar()
  If(inside.known.greaterThan(.5),()=>{
    const at=inside.clip.mul(vec4(world.add(face.mul(mix(GRAZED,LIFT,smoothstep(0,.4,dot(face,tones.sunDir))))),1)).xyz.toVar(),edge=min(at,at.oneMinus()).toVar()
    const here=smoothstep(0,.04,min(edge.x,edge.y)).mul(step(0,edge.z)).toVar()
    If(here.greaterThan(0),()=>{
      const turn=(interleavedGradientNoise as unknown as (at:Node)=>Node<'float'>)(screenCoordinate.xy).mul(Math.PI*2).toVar()
      const beside=(i:number,n:number)=>{
        const angle=turn.add(i*2.399963)
        return vec2(cos(angle),sin(angle)).mul(Math.sqrt((i+.5)/n)).mul(inside.metre.xy)
      }
      // How far away is what stands before the sun?
      let far:Node<'float'>=float(0)
      for(let i=0;i<4;i++){
        const q=at.xy.add(beside(i,4).mul(.012))
        const depth=(inside.map.load(ivec2(vec2(q.x,q.y.oneMinus()).mul(vec2(WIDE,HIGH)))) as unknown as Node<'vec4'>).r
        far=max(far,depth.sub(at.z).div(inside.metre.z))
      }
      const wide=max(far.mul(DISC),NARROW).toVar()
      let lit:Node<'float'>=float(0)
      for(let i=0;i<6;i++)lit=lit.add(passes(inside.map,at.add(vec4(beside(i,6).mul(wide),0,0).xyz)))
      share.assign(mix(1,lit.div(6),here))
    })
  })
  return share
})()

const frame=new Matrix4(),spot=new Vector3(),along=new Vector3(),up=new Vector3(),sun=new Vector3()
/** Look from the sun `from` at the part of the car around the eye, with the length of the car along the map. Returns how many metres
 * the map covers along the car, across it and away from the sun. */
export function aim(light:DirectionalLight,{body,half,height,eye}:Cabin,from:DirectionalLight){
  const {shadow}=light,{camera}=shadow
  frame.copy(body.matrixWorld).invert()
  // Whole metres, so that the points of the map stay where they are while somebody only turns their head.
  const middle=Math.round(spot.copy(eye).applyMatrix4(frame).z)
  sun.setFromMatrixPosition(from.matrixWorld).sub(spot.setFromMatrixPosition(from.target.matrixWorld)).normalize()
  along.setFromMatrixColumn(body.matrixWorld,2)
  up.crossVectors(sun,along)
  if(up.lengthSq()<1e-4)up.set(0,1,0)
  camera.up.copy(up.normalize())
  light.target.position.set(0,height/2,middle).applyMatrix4(body.matrixWorld)
  light.position.copy(light.target.position).addScaledVector(sun,2*AROUND)
  light.target.updateMatrixWorld()
  light.updateMatrixWorld()
  shadow.updateMatrices(light)
  let x=0,y=0,z=0
  for(const i of [-1,1])for(const j of [0,1])for(const k of [-1,1]){
    spot.set(i*(half+.15),height*j,middle+k*AROUND).applyMatrix4(body.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
    x=Math.max(x,Math.abs(spot.x))
    y=Math.max(y,Math.abs(spot.y))
    z=Math.max(z,Math.abs(spot.z+2*AROUND))
  }
  Object.assign(camera,{left:-x,right:x,top:y,bottom:-y,near:2*AROUND-z,far:2*AROUND+z})
  camera.updateProjectionMatrix()
  shadow.updateMatrices(light)
  return [2*x,2*y,2*z] as const
}

/** Max squared change in the unit sun direction (~1e-5 rad = 0.03 mm over 3 m, < 1/160th texel) that keeps the cached map. */
const SUN_EPS_SQ=1e-10

interface MeshSnap {
  mesh:Mesh
  matrix:Float64Array
  geometryId:number
  drawStart:number
  drawCount:number
  indexVersion:number
  poseTexture:Texture|undefined
  poseVersion:number
  instanceCount:number
  instances:Float32Array|undefined
}

function sameFloats(a:ArrayLike<number>,b:ArrayLike<number>,count:number){
  for(let i=0;i<count;i++)if(a[i]!==b[i])return false
  return true
}

function collectShadowMeshes(root:Object3D,out:Mesh[]){
  if(!root.visible)return
  if(root instanceof Mesh){
    if(!(root.material instanceof Material&&root.material.transparent))out.push(root)
  }
  const {children}=root
  for(let i=0;i<children.length;i++)collectShadowMeshes(children[i],out)
}

function poseOf(mesh:Mesh):Texture|undefined{
  const pose=(mesh.userData as {pose?:{value?:unknown}}).pose
  return pose&&typeof pose==='object'&&pose.value&&typeof pose.value==='object'&&'version' in pose.value?pose.value as Texture:undefined
}

/** Draws that map, right after the one of the street and with the same casters. */
export function createCabinSun(display:Display){
  const light=new DirectionalLight(),{matrix:clip,camera}=light.shadow
  let target:RenderTarget|undefined
  let ready=false
  let lastCar:Object3D|undefined,lastBody:Object3D|undefined,lastCaster:Object3D|undefined,lastRiders:Object3D|undefined
  let lastCasterVersion=-1,lastHalf=NaN,lastHeight=NaN,lastMiddle=NaN,lastRidersVisible=false
  const lastBodyMatrix=new Float64Array(16),lastSun=new Vector3(),lastClip=new Float64Array(16),lastScale:[number,number,number]=[1,1,1]
  const lastCasterMatrix=new Float64Array(16)
  const meshes:Mesh[]=[],snaps:MeshSnap[]=[]
  display.adopt(camera)

  function collectCabinActors(cabin:Cabin,out:Mesh[]){
    out.length=0
    collectShadowMeshes(cabin.riders,out)
    if(cabin.loose)for(let i=0;i<cabin.loose.length;i++)collectShadowMeshes(cabin.loose[i],out)
  }

  function ridersUnchanged(cabin:Cabin){
    if(!cabin.riders.visible&&!cabin.loose?.length)return !lastRidersVisible&&snaps.length===0
    if(cabin.riders.visible!==lastRidersVisible)return false
    collectCabinActors(cabin,meshes)
    if(meshes.length!==snaps.length)return false
    for(let i=0;i<meshes.length;i++){
      const mesh=meshes[i],snap=snaps[i]
      if(mesh!==snap.mesh||mesh instanceof SkinnedMesh)return false
      if(!sameFloats(mesh.matrixWorld.elements,snap.matrix,16))return false
      const {geometry}=mesh,{drawRange,index}=geometry
      if(geometry.id!==snap.geometryId||drawRange.start!==snap.drawStart||drawRange.count!==snap.drawCount)return false
      if((index?.version??-1)!==snap.indexVersion)return false
      const pose=poseOf(mesh)
      if(pose!==snap.poseTexture||(pose?.version??-1)!==snap.poseVersion)return false
      if(mesh instanceof InstancedMesh){
        const n=mesh.count
        if(n!==snap.instanceCount)return false
        if(n>0&&(!snap.instances||!sameFloats(mesh.instanceMatrix.array,snap.instances,n*16)))return false
      }
    }
    return true
  }

  function snapshotRiders(cabin:Cabin){
    lastRidersVisible=cabin.riders.visible
    snaps.length=0
    collectCabinActors(cabin,meshes)
    for(let i=0;i<meshes.length;i++){
      const mesh=meshes[i]
      if(mesh instanceof SkinnedMesh){snaps.length=0;return false}
      const {geometry}=mesh,{drawRange,index}=geometry,pose=poseOf(mesh)
      let instanceCount=0,instances:Float32Array|undefined
      if(mesh instanceof InstancedMesh){
        instanceCount=mesh.count
        if(instanceCount>0)instances=Float32Array.from((mesh.instanceMatrix.array as Float32Array).subarray(0,instanceCount*16))
      }
      snaps.push({
        mesh,matrix:Float64Array.from(mesh.matrixWorld.elements),geometryId:geometry.id,
        drawStart:drawRange.start,drawCount:drawRange.count,indexVersion:index?.version??-1,
        poseTexture:pose,poseVersion:pose?.version??-1,instanceCount,instances,
      })
    }
    return true
  }

  function reset(){ready=false}

  return {
    reset,
    /** `caster` is the car as one mesh. Without a car nothing inside throws a shadow. */
    draw(cabin:Cabin|undefined,caster:Object3D|undefined,from:DirectionalLight,scene:Scene,like:RenderTarget){
      inside.known.value=0
      if(!cabin||!caster){ready=false;return}
      if(!target){
        target=like.clone()
        target.setSize(WIDE,HIGH)
        inside.map.value=target.depthTexture!
        // Steady materials look at their maps again only when this goes up.
        streetSun.edition.value++
        display.rebind()
        ready=false
      }
      frame.copy(cabin.body.matrixWorld).invert()
      const middle=Math.round(spot.copy(cabin.eye).applyMatrix4(frame).z)
      sun.setFromMatrixPosition(from.matrixWorld).sub(spot.setFromMatrixPosition(from.target.matrixWorld)).normalize()
      const casterVersion=(caster.userData as {casterVersion?:number}).casterVersion
      const casterSame=caster===lastCaster&&(
        typeof casterVersion==='number'?casterVersion===lastCasterVersion:
          !(caster instanceof BatchedMesh)&&sameFloats(caster.matrixWorld.elements,lastCasterMatrix,16))
      if(ready&&cabin.car===lastCar&&cabin.body===lastBody&&casterSame&&cabin.riders===lastRiders&&
        cabin.half===lastHalf&&cabin.height===lastHeight&&middle===lastMiddle&&
        sameFloats(cabin.body.matrixWorld.elements,lastBodyMatrix,16)&&
        sun.distanceToSquared(lastSun)<=SUN_EPS_SQ&&ridersUnchanged(cabin)){
        inside.metre.value.set(1/lastScale[0],1/lastScale[1],(display.reversedDepthBuffer?1:-1)/lastScale[2])
        inside.clip.value.fromArray(lastClip)
        inside.known.value=1
        return
      }
      const [wide,high,deep]=aim(light,cabin,from)
      inside.metre.value.set(1/wide,1/high,(display.reversedDepthBuffer?1:-1)/deep)
      inside.clip.value.copy(clip)
      inside.known.value=1
      const {children}=scene,{autoClear}=display,missed=display.missed
      scene.children=[caster,cabin.riders,...cabin.loose??[]]
      display.autoClear=true
      display.setRenderTarget(target)
      try{display.withKeep(o=>!(o instanceof Mesh&&o.material instanceof Material&&o.material.transparent),()=>display.render(scene,camera))}
      finally{
        scene.children=children
        display.autoClear=autoClear
      }
      const cacheable=display.missed===missed&&snapshotRiders(cabin)
      ready=cacheable
      if(cacheable){
        lastCar=cabin.car
        lastBody=cabin.body
        lastCaster=caster
        lastRiders=cabin.riders
        lastCasterVersion=typeof casterVersion==='number'?casterVersion:-1
        lastCasterMatrix.set(caster.matrixWorld.elements)
        lastHalf=cabin.half
        lastHeight=cabin.height
        lastMiddle=middle
        lastBodyMatrix.set(cabin.body.matrixWorld.elements)
        lastSun.copy(sun)
        lastClip.set(clip.elements)
        lastScale[0]=wide;lastScale[1]=high;lastScale[2]=deep
      }
    },
  }
}
