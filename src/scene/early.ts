import {Frustum,InstancedMesh,Matrix4,type Material,type Object3D,type PerspectiveCamera,type RenderTarget,type Scene} from 'three'
import {drawable,missing,shapeKey,type Drawn} from '../render/hold.js'
import {paintAhead} from '../render/drawn.js'
import type {Display} from '../render/gpu/display.js'

// Safari builds the shaders of a phone one after another, in a process of its own. That process has nothing to do while
// the page unpacks the streets around the first stop, and then the whole ride waits for it. So what stands there already
// has its shaders built meanwhile. Pictures and shapes go to the graphics card first and one at a time, because Safari
// sends nothing while it builds.

/** Shaders ordered together, about a second of work for a phone. More would keep the pictures of the first view waiting. */
const GROUP=5
/** Bytes on their way at once. */
const LOAD=2<<20

interface First {o:Drawn;material:Material}
type Card=Pick<Display,'ahead'|'holds'|'initTexture'|'sendShape'|'drawn'>

/** One shape for each shader that this eye sees, those of the shape with the most of the picture first. */
export function firstOfEach(roots:readonly Object3D[],eye:PerspectiveCamera,known:WeakMap<Material,Set<string>>):First[]{
  const found:(First&{size:number})[]=[],taken=new Set<string>()
  eye.updateMatrixWorld()
  const {coordinateSystem,reversedDepth}=eye as PerspectiveCamera&{reversedDepth:boolean}
  const view=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse),coordinateSystem,reversedDepth)
  for(const root of roots)if(root.visible)root.traverseVisible(o=>{
    if(!drawable(o)||!o.layers.test(eye.layers)||o instanceof InstancedMesh&&!o.count||o.frustumCulled&&!view.intersectsObject(o))return
    const key=shapeKey(o),ball=o.geometry.boundingSphere
    const size=ball&&o.frustumCulled?ball.radius/Math.max(1,ball.center.clone().applyMatrix4(o.matrixWorld).distanceTo(eye.position)):Infinity
    for(const material of [o.material].flat()){
      const name=material.uuid+key
      if(!material.visible||taken.has(name)||known.get(material)?.has(key))continue
      taken.add(name)
      found.push({o,material,size})
    }
  })
  return found.sort((a,b)=>b.size-a.size)
}

/** `roots` hold what every ride from here shows. Rain and the like say only in the first picture whether they are there. */
export function createEarly(display:Card,scene:Scene,camera:PerspectiveCamera,target:RenderTarget,roots:()=>readonly Object3D[]){
  const known=new WeakMap<Material,Set<string>>()
  let turn=0,built=0,busy=Promise.resolve()
  async function build(eye:PerspectiveCamera,now:number){
    // The streets arrive meanwhile, so look again after each round.
    let load=0
    for(let idle=0;turn===now&&!document.hidden&&idle<40;){
      const list=firstOfEach(roots(),eye,known)
      if(!list.length){
        idle++
        await new Promise(done=>setTimeout(done,100))
        continue
      }
      idle=0
      const group=list.slice(0,GROUP)
      for(const {o,material} of group){
        const keys=known.get(material)??new Set
        known.set(material,keys.add(shapeKey(o)))
        let sent=display.sendShape(o.geometry)
        for(const map of missing(display,material)){
          for(const _ of paintAhead(map)){/* All of it, as the loading picture is up. */}
          display.initTexture(map)
          sent+=LOAD
        }
        // Safari keeps a copy of everything on its way.
        if((load+=sent)<LOAD)continue
        load=0
        await display.drawn()
        if(turn!==now)return
      }
      await display.ahead(scene,camera,[...new Set(group.map(f=>f.o))],target).ready
      built+=group.length
    }
  }
  return {
    /** Shapes whose shaders were ordered so far. */
    get built(){return built},
    /** Build what this eye will see, until `stop`. */
    begin(eye:PerspectiveCamera){busy=build(eye,++turn).catch(()=>{})},
    /** The shader that is being built is still finished. */
    stop(){turn++;return busy},
  }
}
