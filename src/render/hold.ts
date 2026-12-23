import * as T from 'three'
import {paintAhead} from './drawn.js'
import type {Steps} from '../core/works.js'
import type {Display,Order} from './gpu/display.js'

export type Drawn=T.Mesh|T.Points|T.Line|T.Sprite

export function drawable(o:T.Object3D):o is Drawn{
  return o instanceof T.Mesh||o instanceof T.Points||o instanceof T.Line||o instanceof T.Sprite
}

const kinds=new WeakMap<object,string>()
/** A look at numbers that are packed away would unpack them. The first answer
 * stays, or a shape would ask again when its shader unpacks them. */
function kind(list:T.BufferAttribute|T.InterleavedBuffer){
  let name=kinds.get(list)
  if(!name)kinds.set(list,name=Object.getOwnPropertyDescriptor(list,'array')?.get?'packed':list.array.constructor.name)
  return name
}

/** The same material needs another shader for another kind of shape. A shape that is
 * mirrored, that packs its numbers in another way or that can change its form, needs one of its own too. */
export function shapeKey(o:Drawn){
  const instanced=o instanceof T.InstancedMesh?o.instanceColor?2:1:0
  const formats=Object.entries(o.geometry.attributes).map(([name,a])=>{
    const list=a instanceof T.InterleavedBufferAttribute?a.data:a
    return [name,a.itemSize,a.normalized?1:0,kind(list),list instanceof T.BufferAttribute?0:list.stride].join(':')
  })
  const morphs=Object.entries(o.geometry.morphAttributes).map(([name,targets])=>name+targets.length)
  return [o.type,instanced,o.receiveShadow,o instanceof T.Mesh&&o.matrixWorld.determinant()<0,...formats,'morphs',...morphs].join()
}

/** The pictures of a material that are not on the graphics chip yet. */
function missing(display:Pick<Display,'holds'>,material:T.Material){
  const maps:T.Texture[]=[]
  for(const value of Object.values(material) as unknown[]){
    if(!(value instanceof T.Texture)||value.isRenderTargetTexture||!value.version)continue
    if(!display.holds(value))maps.push(value)
  }
  return maps
}

interface Wanted {
  o:Drawn;material:T.Material;key:string;target:T.RenderTarget|null
  near:number;seen:boolean;order?:Order;patience:number
}

/** Leaves a shape out of the picture while its shader compiles and its pictures
 * are uploaded, so that the first sight of a new material does not stop a phone.
 * The rest of the frame goes on, and the shape appears a moment later. In quiet
 * frames it also compiles for what is around the eye but not in view. `never`
 * names what must not be missing for even one frame. Those wait for their
 * shader as usual. What `waits` names does too, but is compiled ahead when it can be. */
export function createHold(display:Pick<Display,'ahead'|'holds'|'preparing'|'initTexture'|'getRenderTarget'|'render'|'renderObject'>,scene:T.Scene,camera:T.Camera,never:(o:T.Object3D)=>boolean,waits:(o:T.Object3D)=>boolean=()=>false,now=()=>performance.now()){
  const known=new WeakMap<T.Material,Set<string>>(),compiled=new WeakMap<T.Material,Set<string>>()
  const last=new WeakMap<T.Object3D,T.Material>()
  const eye=new T.Vector3(),at=new T.Vector3()
  let on=false,after=0,target=display.getRenderTarget(),queue:Wanted[]=[],working:Wanted[]=[],place:{x:number;z:number}|undefined,look:Iterator<undefined>|undefined
  const add=(to:WeakMap<T.Material,Set<string>>,material:T.Material,key:string)=>{
    const keys=to.get(material)
    if(keys)keys.add(key)
    else to.set(material,new Set([key]))
  }
  function attached(o:T.Object3D|null){
    while(o&&o!==scene)o=o.parent
    return !!o
  }
  function distance(o:Drawn){
    const {boundingSphere}=o.geometry
    if(!boundingSphere)return o.getWorldPosition(at).distanceTo(eye)
    return at.copy(boundingSphere.center).applyMatrix4(o.matrixWorld).distanceTo(eye)-boundingSphere.radius
  }
  const asked=(material:T.Material,key:string)=>[...working,...queue].find(item=>item.material===material&&item.key===key)
  const wanted=(o:Drawn,material:T.Material,key:string,seen:boolean):Wanted=>
    ({o,material,key,seen,target,near:distance(o),patience:0})
  function want(o:Drawn,material:T.Material,key:string,seen:boolean){
    const item=asked(material,key)
    if(item)item.seen||=seen
    else queue.push(wanted(o,material,key,seen))
  }
  function mayDraw(o:T.Object3D,material:T.Material){
    if(last.get(o)===material||!drawable(o))return true
    const key=shapeKey(o)
    if(!known.get(material)?.has(key)){
      if(on&&after<=0&&!never(o)&&!waits(o)){
        want(o,material,key,true)
        return false
      }
      add(known,material,key)
    }
    last.set(o,material)
    return true
  }
  // Paint and upload in different frames. Small pictures can share one.
  let painting:{map:T.Texture;steps:Steps}|undefined
  function upload(material:T.Material,end:number){
    for(const map of missing(display,material)){
      if(painting?.map!==map)painting={map,steps:paintAhead(map)}
      while(!painting.steps.next().done)if(now()>end)return false
      painting=undefined
      if(now()>end)return false
      display.initTexture(map)
    }
    return true
  }
  function finish(item:Wanted,end:number){
    const {material,key}=item
    // Paint a part at a time first, or the order would paint it all at once.
    if(!item.order){
      if(!upload(material,end))return false
      start([item])
    }
    if(!item.order?.done&&now()<item.patience)return false
    add(compiled,material,key)
    if(item.seen)add(known,material,key)
    return true
  }
  function start(items:readonly Wanted[]){
    if(!items.length)return
    const order=display.ahead(scene,camera,items.map(item=>item.o),items[0].target)
    for(const item of items)Object.assign(item,{order,patience:now()+2500})
  }
  /** Walk the shown parts of the scene, a few at a time. */
  function* around():Generator<undefined,void>{
    const stack:T.Object3D[]=[scene]
    for(let o=stack.pop();o;o=stack.pop()){
      if(!o.visible||never(o))continue
      if(drawable(o)&&o.layers.test(camera.layers)&&distance(o)<700){
        const key=shapeKey(o)
        for(const m of [o.material].flat()){
          // A picture takes memory, so it waits until somebody looks.
          if(m.visible&&!known.get(m)?.has(key)&&!compiled.get(m)?.has(key)&&!missing(display,m).length)want(o,m,key,false)
        }
      }
      stack.push(...o.children)
      yield
    }
  }
  function step(view:T.Camera){
    const began=now(),end=began+5
    eye.setFromMatrixPosition(view.matrixWorld)
    working=working.filter(item=>now()>end||!finish(item,end))
    // Many at once would delay the frames behind them.
    while(queue.length&&working.length<4&&now()<end){
      const item=queue.reduce((a,b)=>(a.seen===b.seen?b.near<a.near:b.seen)?b:a)
      queue=queue.filter(other=>other!==item)
      // It may have gone while it waited. Its shader would never be released.
      if(!attached(item.o))continue
      if(finish(item,end))continue
      working.push(item)
    }
    if(working.length||queue.length)return
    if(!look&&(!place||Math.hypot(place.x-eye.x,place.z-eye.z)>40)){
      place={x:eye.x,z:eye.z}
      look=around()
    }
    while(look&&now()<began+.5&&!queue.length)if(look.next().done)look=undefined
  }
  const draw=display.renderObject,render=display.render
  display.renderObject=(...args)=>{
    const [object,root,,,material]=args
    // The sun's map draws the city in a material of its own.
    if(root!==scene||root.overrideMaterial||display.preparing||mayDraw(object,material))draw.apply(display,args)
  }
  display.render=function(root,view){
    const own=root===scene&&!scene.overrideMaterial
    if(own)target=display.getRenderTarget()
    render.call(display,root,view)
    if(!own||!on)return
    if(after>0)after--
    else step(view)
  }
  return {
    /** Whether something in view is still left out. A paused game must keep drawing. */
    get busy(){return on&&(after>0||[...working,...queue].some(item=>item.seen))},
    /** Start holding once a few whole pictures have been drawn. */
    begin(pictures=3){on=true;after=pictures},
    /** Draw everything at once again, as behind a loading cover. */
    end(){on=false},
    /** Whether this has been in the picture as it is now, and so will not be left out. */
    drawn:(o:T.Mesh)=>last.get(o)===o.material,
    /** Whether all of these can be drawn without a wait. Asks for the others. */
    ready(objects:readonly T.Object3D[]){
      if(!on||after>0)return true
      const items:Wanted[]=[]
      let ready=true
      for(const root of objects)root.traverse(o=>{
        if(!drawable(o))return
        const key=shapeKey(o)
        for(const material of [o.material].flat()){
          if(known.get(material)?.has(key)||items.some(item=>item.material===material&&item.key===key))continue
          const item=asked(material,key)
          if(item){item.seen=true;ready=false}
          else items.push(wanted(o,material,key,true))
        }
      })
      if(!items.length)return ready
      // Small pictures come along. Painted ones take their turn.
      start(items.filter(item=>!missing(display,item.material).length))
      working.push(...items)
      return false
    },
  }
}
export type Hold=ReturnType<typeof createHold>
