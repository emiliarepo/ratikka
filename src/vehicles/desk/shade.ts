import {Material,Matrix4,Mesh,OrthographicCamera,Quaternion,Scene,Vector3,type Object3D} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,float,max,min,mix,modelWorldMatrix,select,step,varying,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from '../../render/gpu/display.js'
import {cabGlow} from '../../render/gpu/lamplight.js'
import {matrix,number,triple} from '../../render/gpu/nodes.js'
import {lightMap,passes,pick,pictureNode,shadowPaint} from '../../render/gpu/passes.js'
import {initialLevel} from '../../render/levels.js'
import {tones,windowSun} from '../../render/rainlight/shaders.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** Metres from the middle of the map to its edge and through it from the light, and texels along a side. */
const HALF=1.2,DEEP=4,SIZE=2048,TEXEL=2*HALF/SIZE
/** The middle of the desk, from the tip of the vehicle. */
const MIDDLE=new Vector3(0,1.42,.55)
/** Metres of soft edge for each metre from what throws the shadow, and the most metres: for the sun, and for a street lamp, which is large and near. */
const SUN={spread:.006,most:.008},LAMP={spread:.04,most:.02}
/** The way from the desk to the bright part of the windscreen, in the frame of the cab, and a coarse map of what stands in it: texels along its side, and how
 * many metres around a place it looks. */
const FRONT=new Vector3(0,.75,-.66).normalize(),COARSE=320,ROUND=.036
/** What everything in the driver's cab keeps the sun from by day, or the nearest street lamp at night. There is one map, for the cab that somebody drives. */
const map=pictureNode(lightMap({}).depthTexture),clip=matrix(),stand=triple(),spread=number(),most=number(),towards=number(-1/DEEP),bySun=number(),byLamp=number()
const broad=pictureNode(lightMap({}).depthTexture),broadClip=matrix(),bySky=number()
map.mergeable=broad.mergeable=false
/** Goes up when the map is another one. Steady materials that read it must watch this. */
export const shadeEdition={value:0}

const disc=(n:number)=>Array.from({length:n},(_,i)=>{
  const r=Math.sqrt((i+.5)/n),a=i*2.399963
  return vec2(r*Math.cos(a),r*Math.sin(a))
})
const here=varying(step(modelWorldMatrix.mul(vec4(0,0,0,1)).xyz.sub(stand).length(),.05))
/** The share of the sun and of the lamp that no thing in the cab keeps from a place whose face looks along `n`. */
export const clearOf=Fn(([from,n]:[V3,V3])=>{
  const clear=float(1).toVar()
  If(here.mul(max(bySun,byLamp)).greaterThan(.5),()=>{
    const metre=vec3(1/(2*HALF),1/(2*HALF),towards).toVar(),at=clip.mul(vec4(from.add(n.mul(TEXEL*1.3)),1)).xyz.toVar()
    // The face as the light sees it, so that a slope does not shade itself.
    const face=clip.mul(vec4(n,0)).xyz.div(metre).toVar(),slope=face.xy.div(max(face.z,.12)).toVar()
    const beside=(off:Node<'vec2'>)=>vec3(at.xy.add(off.mul(metre.xy)),at.z.add(slope.dot(off).negate().add(.0012).mul(towards)))
    const near=float(0).toVar(),found=float(0).toVar(),size=vec2(SIZE)
    for(const off of disc(7)){
      const q=beside(off.mul(most)).toVar(),gap=pick(map,q.xy,size).r.sub(q.z).div(towards).toVar(),hit=step(.0004,gap)
      near.addAssign(gap.mul(hit))
      found.addAssign(hit)
    }
    If(found.greaterThan(0),()=>{
      const soft=near.div(found).mul(spread).clamp(TEXEL*.8,most).toVar(),sum=float(0).toVar(),taps=disc(16)
      for(const off of taps)sum.addAssign(passes(map,beside(off.mul(soft))))
      clear.assign(sum.div(taps.length))
    })
    const edge=min(at.xy,at.xy.oneMinus())
    clear.assign(select(min(edge.x,edge.y).greaterThan(.02),clear,1))
  })
  return vec2(mix(1,clear,bySun),mix(1,clear,byLamp))
})
/** The share of the light of the street and the sky that things in the cab let through to a place whose face looks along `n`: under a hand, behind a cup and
 * between switches it is dark, with a wide soft edge. */
export const openTo=Fn(([from,n]:[V3,V3])=>{
  const open=float(1).toVar(),turned=n.dot(vec3(FRONT.x,FRONT.y,FRONT.z)).toVar()
  If(here.mul(bySky).mul(turned).greaterThan(.22),()=>{
    const metre=vec3(1/(2*HALF),1/(2*HALF),towards).toVar(),at=broadClip.mul(vec4(from.add(n.mul(.011)),1)).xyz.toVar()
    const face=broadClip.mul(vec4(n,0)).xyz.div(metre).toVar(),slope=face.xy.div(max(face.z,.3)).toVar(),sum=float(0).toVar(),taps=disc(14)
    for(const tap of taps){
      const off=tap.mul(ROUND).toVar()
      sum.addAssign(passes(broad,vec3(at.xy.add(off.mul(metre.xy)),at.z.add(slope.dot(off).negate().add(.004).mul(towards)))))
    }
    open.assign(mix(1,sum.div(taps.length),turned.smoothstep(.22,.62)))
  })
  return open
})

/** The glass and the steam let light through. */
const solid=(o:Object3D)=>!(o instanceof Mesh&&o.material instanceof Material&&!o.material.depthWrite)
const way=new Vector3(),centre=new Vector3(),turn=new Quaternion()
/** Draws the maps while somebody drives, the fine one only when a light reaches the cab. `shapes` are the cab itself and what stands in its light. */
export function createDeskShade(display:Display,seated:()=>{cab:Object3D;shapes:readonly Object3D[]}|undefined){
  if(!initialLevel.deep||display.api!=='WebGPU')return
  const scene=new Scene(),onto=new Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,1,0,0,0,0,1)
  const picture=(size:number,to:typeof map)=>{
    const target=lightMap(display)
    target.setSize(size,size)
    to.value=target.depthTexture
    return {target,eye:new OrthographicCamera(-HALF,HALF,HALF,-HALF,0,DEEP)}
  }
  const fine=picture(SIZE,map),coarse=picture(COARSE,broad)
  scene.matrixWorldAutoUpdate=false
  scene.overrideMaterial=shadowPaint()
  shadeEdition.value++
  /** Draw what stands in a light that comes along `way`, and note where the map lies. */
  function draw({target,eye}:typeof fine,cab:Object3D,way:Vector3,to:typeof clip){
    // The rows of the map stay along the desk, so that edges do not crawl when the light turns.
    eye.up.set(1,0,0).applyQuaternion(cab.getWorldQuaternion(turn))
    eye.position.copy(centre).addScaledVector(way.normalize(),DEEP/2)
    eye.lookAt(centre)
    eye.updateMatrixWorld()
    display.adopt(eye)
    to.value.copy(onto).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse).multiply(cab.matrixWorld)
    display.setRenderTarget(target)
    display.withKeep(solid,()=>display.render(scene,eye))
  }
  return ()=>{
    const driven=seated(),sun=windowSun.value>.1,lamp=!sun&&cabGlow.value.w>.015
    bySun.value=Number(sun&&!!driven)
    byLamp.value=Number(lamp&&!!driven)
    bySky.value=Number(!!driven)
    if(!driven)return
    const {cab,shapes}=driven
    const {spread:wide,most:far}=sun?SUN:LAMP
    spread.value=wide
    most.value=far
    stand.value.setFromMatrixPosition(cab.matrixWorld)
    centre.copy(MIDDLE).applyMatrix4(cab.matrixWorld)
    towards.value=(display.reversedDepthBuffer?1:-1)/DEEP
    const before=display.getRenderTarget(),{patient,casting}=display
    scene.children=[...shapes]
    Object.assign(display,{patient:true,casting:true})
    try{
      if(sun)draw(fine,cab,way.copy(tones.sunDir.value),clip)
      else if(lamp)draw(fine,cab,way.set(cabGlow.value.x,cabGlow.value.y,cabGlow.value.z),clip)
      draw(coarse,cab,way.copy(FRONT).transformDirection(cab.matrixWorld),broadClip)
    }
    finally{
      Object.assign(display,{patient,casting})
      scene.children=[]
      display.setRenderTarget(before)
    }
  }
}
