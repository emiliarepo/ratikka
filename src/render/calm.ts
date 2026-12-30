import * as T from 'three'
import {glance} from './cold.js'
import {missing,shapeKey,type Drawn} from './hold.js'
import type {Display,Order} from './gpu/display.js'

// Safari draws nothing while it builds a shader, also when it was asked to do so on the side. On an iPhone one takes 0.1 to
// 0.3 s while the tram stands, and up to 1.1 s at four times the speed. iOS keeps the finished ones, so the first ride after an
// update pays for all of them. Nearly all that a ride needs is in the scene when it starts, hidden or far away.

/** Metres a second below which an eye stands. */
export const STILL=.5
/** Metres between two looks at what is missing. */
const FAR=100
/** Milliseconds between two shaders, and that as a share of what the last one took, so that the picture goes on in between. */
const REST=150,SHARE=1.5
/** The same behind a page. The city stands still there, but the page itself has to follow a finger. */
const PAGE=60,PART=.5
/** A shader that is there after so many milliseconds had been built before. */
const QUICK=40
/** Of so many shaders, one that took longer than this tells that the phone has not kept them. */
const RECENT=6,SLOW=100
/** Milliseconds of a frame for the walk through the scene, and behind a page. */
const LOOK=.5,LONG=3

/** One line of the log: which shader, when it was asked for, ordered and there, in milliseconds, whether the player moved, and why it was built. */
export interface Built {name:string;asked:number;began:number;ready:number;moving:boolean;why:string}
export function nameOf(o:T.Object3D,material:T.Material){
  let named:T.Object3D|null=o
  while(named&&!named.name)named=named.parent
  return (material.name||material.type)+' of '+(named?.name??o.type)
}

type Lists=Record<string,new(length:number)=>T.TypedArray>

/** A shape of three points with the same kinds of numbers. The shader is the same, and nothing large has to be sent. */
export function tiny(o:Drawn,material:T.Material){
  if(!(o instanceof T.Mesh)||o instanceof T.SkinnedMesh||Object.keys(o.geometry.morphAttributes).length)return
  const shape=new T.BufferGeometry(),shared=new Map<object,T.InterleavedBuffer>(),from=o.geometry as T.BufferGeometry
  const room=(list:T.BufferAttribute|T.InterleavedBuffer,length:number)=>{
    // Reading the numbers themselves would unpack them.
    const make=(globalThis as unknown as Lists)[glance(()=>list.array.constructor.name)()]
    return new make(length)
  }
  for(const [name,a] of Object.entries(from.attributes)){
    if(a instanceof T.InterleavedBufferAttribute){
      let data=shared.get(a.data)
      if(!data){
        const {stride}=a.data
        data=a.data instanceof T.InstancedInterleavedBuffer?new T.InstancedInterleavedBuffer(room(a.data,3*stride),stride,a.data.meshPerAttribute):new T.InterleavedBuffer(room(a.data,3*stride),stride)
        shared.set(a.data,data)
      }
      shape.setAttribute(name,new T.InterleavedBufferAttribute(data,a.itemSize,a.offset,a.normalized))
      continue
    }
    const {itemSize,normalized}=a,list=room(a,3*itemSize)
    const own=a instanceof T.InstancedBufferAttribute?new T.InstancedBufferAttribute(list,itemSize,normalized,a.meshPerAttribute)
      :a instanceof T.Float16BufferAttribute?new T.Float16BufferAttribute(list as Uint16Array,itemSize,normalized):new T.BufferAttribute(list,itemSize,normalized)
    own.gpuType=a.gpuType
    shape.setAttribute(name,own)
  }
  if(from.index)shape.setIndex([0,1,2])
  shape.boundingSphere=new T.Sphere()
  let stand:T.Mesh
  if(o instanceof T.InstancedMesh){
    const copies=stand=new T.InstancedMesh(shape,material,1)
    if(o.instanceColor)copies.instanceColor=new T.InstancedBufferAttribute(new Float32Array(3),3)
  }else stand=new T.Mesh(shape,material)
  stand.receiveShadow=o.receiveShadow
  stand.castShadow=o.castShadow
  stand.layers.mask=o.layers.mask
  stand.matrixAutoUpdate=stand.matrixWorldAutoUpdate=false
  if(o.matrixWorld.determinant()<0)stand.matrixWorld.makeScale(-1,1,1)
  // A kind of shape that this does not know would build a shader that nobody needs.
  if(shapeKey(stand)!==shapeKey(o)){shape.dispose();return}
  return stand
}

/** The same material with pictures of one pixel, so that none has to be painted or sent. */
export function blank(display:Pick<Display,'holds'>,material:T.Material){
  const away=new Set(missing(display,material))
  if(!away.size)return material
  if([...away].some(map=>map instanceof T.CubeTexture||map instanceof T.DataArrayTexture||map instanceof T.Data3DTexture||map instanceof T.VideoTexture||map instanceof T.DepthTexture))return
  const own=material.clone(),fields=own as unknown as Record<string,unknown>,small=new Map<T.Texture,T.Texture>()
  // `clone` leaves out what a material got for its shader alone.
  own.onBeforeCompile=material.onBeforeCompile
  own.customProgramCacheKey=material.customProgramCacheKey
  for(const [name,value] of Object.entries(material))if(value instanceof T.Texture&&away.has(value)){
    let map=small.get(value)
    if(!map){
      map=new T.DataTexture(new Uint8Array(4),1,1)
      const {wrapS,wrapT,magFilter,minFilter,colorSpace,channel,anisotropy,matrixAutoUpdate}=value
      Object.assign(map,{wrapS,wrapT,magFilter,minFilter,colorSpace,channel,anisotropy,matrixAutoUpdate,needsUpdate:true})
      small.set(value,map)
    }
    fields[name]=map
  }
  return own
}

interface Late {o:Drawn;material:T.Material;key:string;near:number;asked:number}
export interface Calm {
  scene:T.Scene
  /** Is this shader there, or not to be built from here? */
  has(material:T.Material,key:string):boolean
  /** All of this shape can be drawn at once from now on. */
  got(material:T.Material,key:string):void
  /** The same name for materials that have the same shader. With `o`, for what has to be made ready for this shape. */
  name(material:T.Material,key:string,o?:Drawn):string
  skips(o:T.Object3D):boolean
  distance(o:Drawn):number
  /** Does the player stand, so that a wait hardly shows? */
  still():boolean
  order(shape:T.Mesh):Order
  note?(line:Built):void
}

/** Builds the shaders of all that is in the scene while the tram stands: one at a time, the nearest first, with a rest after
 * each. Hidden things count too. Call `step` in every frame that has nothing else to build, with `unseen` while a page covers
 * the city. */
export function createCalm(display:Pick<Display,'holds'>,{scene,has,got,name,skips,distance,still,order,note}:Calm,now=()=>performance.now()){
  const built=new Set<string>()
  // Three forgets a shader when the last shape with it goes.
  const kept:T.Mesh[]=[]
  const takes:number[]=[]
  let late:Late[]=[],walk:Iterator<undefined>|undefined,place:T.Vector3|undefined,rest=0,under:{order:Order;began:number;ready?:()=>void;one:Late;why:string}|undefined
  function* look():Generator<undefined,void>{
    const asked=new Map(late.map(({o,material,key,asked})=>[name(material,key,o),asked])),found=new Map<string,Late>(),stack:T.Object3D[]=[scene]
    for(let o=stack.pop();o;o=stack.pop()){
      if(skips(o))continue
      if(o instanceof T.Mesh){
        const key=shapeKey(o)
        for(const material of [o.material as T.Material|T.Material[]].flat())if(material.visible){
          const own=name(material,key,o)
          if(has(material,key)){built.add(own);found.delete(own)}
          else if(!built.has(own)){
            const near=distance(o),other=found.get(own)
            if(!other||near<other.near)found.set(own,{o,material,key,near,asked:asked.get(own)??now()})
          }
        }
      }
      stack.push(...o.children)
      yield
    }
    late=[...found.values()].sort((a,b)=>b.near-a.near)
  }
  function attached(o:T.Object3D|null){
    while(o&&o!==scene)o=o.parent
    return !!o
  }
  return {
    /** How many are left to build. */
    get left(){return late.length},
    get done(){return kept.length},
    still,
    /** This shader is there now. */
    add(material:T.Material,key:string){built.add(name(material,key))},
    /** Would this shader stop the picture? Not when the phone has kept those of the last ride, or when another material has it. */
    slow:(material:T.Material,key:string)=>(takes.length<RECENT||takes.some(took=>took>SLOW))&&!built.has(name(material,key)),
    step(eye:T.Vector3,unseen=false){
      const from=now()
      if(under){
        if(!under.order.done)return
        const took=from-under.began
        under.ready?.()
        note?.({name:nameOf(under.one.o,under.one.material),asked:under.one.asked,began:under.began,ready:from,moving:!still(),why:under.why})
        takes.push(took)
        if(takes.length>RECENT)takes.shift()
        rest=took<QUICK?from:from+(unseen?Math.max(PAGE,PART*took):Math.max(REST,SHARE*took))
        under=undefined
      }
      if(!unseen&&!still()||from<rest)return
      if(!walk&&(!place||place.distanceTo(eye)>FAR)){
        place=eye.clone()
        walk=look()
        // What is known to be missing goes on meanwhile, the nearest to this place first. A slow phone needs seconds for the walk.
        for(const one of late)one.near=distance(one.o)
        late.sort((a,b)=>b.near-a.near)
      }
      while(walk&&now()<from+(unseen?LONG:LOOK))if(walk.next().done)walk=undefined
      if(walk&&!late.length)return
      for(let one=late.pop();one;one=late.pop()){
        const {o,material,key}=one,own=name(material,key,o)
        if(built.has(own)||has(material,key)||!attached(o))continue
        built.add(own).add(name(material,key))
        const plain=blank(display,material),shape=plain&&tiny(o,plain)
        if(!shape)continue
        kept.push(shape)
        // With other pictures it is another material.
        under={order:order(shape),began:from,ready:plain===material?()=>{got(material,key)}:undefined,one,why:unseen?'behind a page':'at a halt'}
        return
      }
    }
  }
}
