import * as T from 'three'
import {paintAhead} from './drawn.js'
import {waiting} from './prime.js'
import type {Steps} from '../core/works.js'

export type Drawn=T.Mesh|T.Points|T.Line|T.Sprite
type Program=NonNullable<T.WebGLRenderer['info']['programs']>[number]

export function drawable(o:T.Object3D):o is Drawn{
  return o instanceof T.Mesh||o instanceof T.Points||o instanceof T.Line||o instanceof T.Sprite
}

/** The same material needs another shader for another kind of shape. */
export function shapeKey(o:Drawn){
  const instanced=o instanceof T.InstancedMesh?o.instanceColor?2:1:0
  return [o.type,instanced,o.receiveShadow,...Object.keys(o.geometry.attributes)].join()
}

/** Ask for the shaders of these shapes, and not of what hangs below them. */
export function compileFor(display:T.WebGLRenderer,scene:T.Scene,view:T.Camera,shapes:readonly Drawn[]){
  const group=new T.Group()
  group.traverse=visit=>shapes.forEach(visit)
  group.traverseVisible=()=>{}
  display.compile(group,view,scene)
}

/** The pictures of a material that are not on the graphics chip yet. */
function missing(display:T.WebGLRenderer,material:T.Material){
  const maps:T.Texture[]=[]
  for(const value of Object.values(material) as unknown[]){
    if(!(value instanceof T.Texture)||value.isRenderTargetTexture||!value.version)continue
    const held=display.properties.get(value) as {__version?:number}
    if(held.__version!==value.version)maps.push(value)
  }
  return maps
}

interface Wanted {
  o:Drawn;material:T.Material;key:string;target:T.WebGLRenderTarget|null;planes:T.Plane[]
  near:number;seen:boolean;programs:Program[];patience:number
}

/** Leaves a shape out of the picture while its shader compiles and its pictures
 * are uploaded, so that the first sight of a new material does not stop a phone.
 * The rest of the frame goes on, and the shape appears a moment later. In quiet
 * frames it also compiles for what is around the eye but not in view. `never`
 * names what must not be missing for even one frame. Those wait for their
 * shader as usual. What `waits` names does too, but is compiled ahead when it can be. */
export function createHold(display:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,never:(o:T.Object3D)=>boolean,waits:(o:T.Object3D)=>boolean=()=>false,now=()=>performance.now()){
  const known=new WeakMap<T.Material,Set<string>>(),compiled=new WeakMap<T.Material,Set<string>>()
  const last=new WeakMap<T.Object3D,T.Material>()
  const eye=new T.Vector3(),at=new T.Vector3()
  let on=false,after=0,target=display.getRenderTarget(),planes=display.clippingPlanes,queue:Wanted[]=[],working:Wanted[]=[],place:{x:number;z:number}|undefined,look:Iterator<undefined>|undefined
  const programs=()=>display.info.programs??[]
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
    ({o,material,key,seen,target,planes,near:distance(o),programs:[],patience:0})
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
    // A tile may have gone while it waited, and its shader with it.
    const programs=item.programs=item.programs.filter(p=>display.info.programs?.includes(p))
    if(now()<item.patience&&programs.some(waiting))return false
    // The first use reads a shader's inputs back.
    while(programs.length){
      if(now()>end)return false
      const program=programs.pop()
      if(program&&!waiting(program))program.getUniforms()
    }
    add(compiled,material,key)
    // A picture takes memory, so it waits until somebody looks.
    if(!item.seen)return true
    if(!upload(material,end))return false
    add(known,material,key)
    return true
  }
  function start(items:readonly Wanted[]){
    items=items.filter(item=>!compiled.get(item.material)?.has(item.key))
    if(!items.length)return
    const {target,planes}=items[0]
    const before=programs().length,was=display.getRenderTarget(),cuts=display.clippingPlanes
    try{
      // Setting even the same target again moves the picture by a pixel at some sizes.
      if(target!==was)display.setRenderTarget(target)
      display.clippingPlanes=planes
      compileFor(display,scene,camera,items.map(item=>item.o))
    }finally{
      display.clippingPlanes=cuts
      if(target!==was)display.setRenderTarget(was)
    }
    // Another material may have asked for the same shader a moment ago.
    const fresh=programs().slice(before)
    for(const item of items){
      const {currentProgram}=display.properties.get(item.material) as {currentProgram?:Program}
      item.programs=[...new Set([...fresh,...currentProgram?[currentProgram]:[]])]
      item.patience=now()+2500
    }
  }
  /** Walk the shown parts of the scene, a few at a time. */
  function* around():Generator<undefined,void>{
    const stack:T.Object3D[]=[scene]
    for(let o=stack.pop();o;o=stack.pop()){
      if(!o.visible||never(o))continue
      if(drawable(o)&&o.layers.test(camera.layers)&&distance(o)<700){
        const key=shapeKey(o)
        for(const m of [o.material].flat())if(m.visible&&!known.get(m)?.has(key)&&!compiled.get(m)?.has(key))want(o,m,key,false)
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
      start([item])
      working.push(item)
    }
    if(working.length||queue.length)return
    if(!look&&(!place||Math.hypot(place.x-eye.x,place.z-eye.z)>40)){
      place={x:eye.x,z:eye.z}
      look=around()
    }
    while(look&&now()<began+.5&&!queue.length)if(look.next().done)look=undefined
  }
  const draw=display.renderBufferDirect,render=display.render
  display.renderBufferDirect=function(view,root,geometry,material,object,group){
    if(root!==scene||mayDraw(object,material))draw.call(display,view,root,geometry,material,object,group)
  }
  display.render=function(root,view){
    if(root===scene){target=display.getRenderTarget();planes=display.clippingPlanes}
    render.call(display,root,view)
    if(root!==scene||!on)return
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
    /** Whether all of these can be drawn without a wait. Most new parts of the
     * city share a shader that is there already. Asks for the others. */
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
      start(items)
      for(const item of items){
        if(item.programs.some(waiting)||missing(display,item.material).length){working.push(item);ready=false}
        else add(known,item.material,item.key)
      }
      return ready
    },
  }
}
export type Hold=ReturnType<typeof createHold>
