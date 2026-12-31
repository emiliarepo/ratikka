import {Frustum,InstancedMesh,Matrix4,Vector3,type Camera,type Material,type Object3D,type PerspectiveCamera,type RenderTarget,type Scene} from 'three'
import {drawable,missing,shaderKey,shadowKey,shapeKey,type Drawn} from '../render/hold.js'
import {paintAhead} from '../render/drawn.js'
import type {Display} from '../render/gpu/display.js'
import type {View} from './warm.js'

// Safari builds the shaders of a phone one after another, in a process of its own. That process has nothing to do while a
// player chooses a journey, and after an update the whole ride would then wait for it. So the shaders of what stands there
// already are built meanwhile. Pictures and shapes go to the graphics card first, because Safari sends nothing while it builds.

type Card=Pick<Display,'ahead'|'holds'|'initTexture'|'sendShape'|'drawn'>
export interface First {o:Drawn;material:Material;name:string;eye:Camera;target:RenderTarget|null;/** Only the shader that draws its shadow. */shadow?:boolean}
/** Milliseconds between two looks for more. */
const LOOK=300
/** What fills less of the picture than this waits for the list of the first picture: metres of its radius for each metre that it is away. */
const SMALL=.05
/** Metres around the eye in which the sun map of a phone has shadows. */
const SHADED=80

const ballOf=(o:Drawn)=>o instanceof InstancedMesh?o.boundingSphere:o.geometry.boundingSphere

/** Before the streets stand: one shape for each shader of `own`, which every ride shows, and of what stands large before the eye
 * where a journey would begin. */
export function firstGuess(own:readonly Object3D[],city:readonly Object3D[],eye:PerspectiveCamera,target:RenderTarget):First[]{
  const found=new Map<string,First&{size:number}>()
  eye.updateMatrixWorld()
  const {coordinateSystem,reversedDepth}=eye as PerspectiveCamera&{reversedDepth:boolean}
  const view=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse),coordinateSystem,reversedDepth)
  const look=(o:Object3D,mine:boolean)=>{
    if(!drawable(o)||!o.layers.test(eye.layers)||o instanceof InstancedMesh&&!o.count)return
    const ball=ballOf(o)
    let size=1
    if(!mine&&o.frustumCulled&&ball){
      size=ball.radius/Math.max(1,ball.center.clone().applyMatrix4(o.matrixWorld).distanceTo(eye.position))
      if(size<SMALL||!view.intersectsObject(o))return
    }
    const key=shapeKey(o)
    for(const material of [o.material].flat())if(material.visible){
      const name=shaderKey(material,key)
      if((found.get(name)?.size??0)<size)found.set(name,{o,material,name,size,eye,target})
    }
  }
  // The own vehicle is hidden until the journey begins.
  for(const root of own){
    look(root,true)
    for(const child of root.children)child.traverseVisible(o=>{look(o,true)})
  }
  for(const root of city)root.traverseVisible(o=>{look(o,false)})
  return [...found.values()].sort((a,b)=>b.size-a.size)
}

/** The same for the first picture as the journey itself would draw it. */
export function firstOfViews(views:readonly View[]):First[]{
  const found=new Map<string,First>()
  for(const [i,{eye,target,drawn}] of views.entries())for(const o of drawn){
    const key=shapeKey(o)
    for(const material of [o.material].flat())if(material.visible){
      const name=shaderKey(material,key)+(i?' '+target?.texture.id:'')
      if(!found.has(name))found.set(name,{o,material,name,eye,target})
    }
  }
  return [...found.values()]
}

/** Of what casts a shadow around the eye. A ride draws these in its first seconds. */
export function firstShadows(roots:readonly Object3D[],eye:Camera):First[]{
  const found=new Map<string,First>(),from=new Vector3().setFromMatrixPosition(eye.matrixWorld),at=new Vector3()
  for(const root of roots)root.traverseVisible(o=>{
    if(!o.castShadow||!drawable(o)||o instanceof InstancedMesh&&!o.count)return
    const ball=ballOf(o)
    if(o.frustumCulled&&ball&&at.copy(ball.center).applyMatrix4(o.matrixWorld).distanceTo(from)-ball.radius>SHADED)return
    for(const material of [o.material].flat()){
      const name=shadowKey(o,material)
      if(material.visible&&!found.has(name))found.set(name,{o,material,name,eye,target:null,shadow:true})
    }
  })
  return [...found.values()]
}

/** Build shaders for as long as `rest` allows, one at a time. It waits for a moment in which nobody touches the page, and says
 * whether to go on. `look` finds what the ride needs, the most important first, and `turn` changes when it would find other things. */
export async function buildEarly(display:Card,scene:Scene,look:()=>readonly First[],turn:()=>unknown,
  rest:()=>Promise<boolean>,shadow?:(o:Drawn)=>Promise<unknown>,pause=(ms:number)=>new Promise<void>(done=>setTimeout(done,ms))){
  const known=new Set<string>()
  let list:First[]=[],last:unknown
  while(await rest()){
    if(!list.length||turn()!==last){
      last=turn()
      list=look().filter(({name})=>!known.has(name))
    }
    const first=list.shift()
    if(!first){
      await pause(LOOK)
      continue
    }
    const {o,material,name,eye,target}=first
    known.add(name)
    if(first.shadow){
      await shadow?.(o)
      continue
    }
    for(const map of missing(display,material)){
      for(const _ of paintAhead(map))if(!await rest())return known.size
      display.initTexture(map)
    }
    display.sendShape(o.geometry)
    await display.drawn()
    if(!await rest())break
    await display.ahead(scene,eye,[o],target).ready
  }
  return known.size
}
