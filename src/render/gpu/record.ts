import {CustomBlending,Object3D,Sphere,type ArrayCamera,type BufferGeometry,type Camera,type Material,type Scene} from 'three'

/** One draw that Three has found in view and sorted. The same few are filled anew for every picture. */
export interface Item {
  object:Object3D&{geometry?:object;isInstancedMesh?:boolean;isBatchedMesh?:boolean;occlusionTest?:boolean;count?:number}
  geometry:BufferGeometry&{instanceCount?:number};material:Material&{transmission?:number}
  group:object|null;groupOrder:number;renderOrder:number;z:number;clippingContext:object|null
}
/** Three's own record of a draw: one for each shape, material and kind of picture. */
export interface Drawn {
  object:Item['object'];geometry:Item['geometry'];material:Material;context:object;camera:Camera;version:number
  clippingContext:{cacheKey:string}|null;clippingContextCacheKey:string
  initialNodesCacheKey:number;getDynamicCacheKey():number;needsGeometryUpdate:boolean
  getBindings():object[];getDrawParameters():{vertexCount:number;instanceCount:number}|null
}
/** What the graphics card keeps of a recording. */
interface Recording {bundleGPU?:object;renderObjects:Drawn[];version:number}
/** The parts of Three's renderer that a recording needs. */
export interface Host {
  _currentRenderContext:object;_currentRenderBundle:object|null
  _currentRenderObjectFunction:unknown;renderObject:unknown;_handleObjectFunction:unknown;_renderObjectDirect:unknown
  _nodes:{needsRefresh(drawn:Drawn):number;updateBefore(drawn:Drawn):void;updateForRender(drawn:Drawn):void;updateAfter(drawn:Drawn):void}
  _geometries:{updateForRender(drawn:Drawn):void}
  _bindings:{updateForRender(drawn:Drawn):void;updateSharedForRender(drawn:Drawn):void}
  info:{update(object:Object3D,count:number,instances:number):void}
  backend:{get(of:object):object;beginBundle(context:object):void;finishBundle(context:object,bundle:object):void}
}
/** The answers of `needsRefresh`. */
const NONE=0,ALL=2
/** Metres along a side of the squares that are recorded together. */
const CELL=200
/** The same for large shapes, such as the far ground, and for those with a set order, such as the houses of a tile. They are few. */
const WIDE=600
/** Fewer than this many draws are not worth a recording. With `spare`, a recording outlives what passes the edge of the view, so it pays sooner. */
const few=(spare:unknown)=>spare?2:4
/** Pictures that a shape has to stay as it is before it is recorded. */
const CALM=8
/** What a recorded shape that is out of view costs, as a share of a draw that Three prepares. */
const UNSEEN=.25

interface Rest {
  /** Pictures since Three last had to prepare the shape again. Negative after a change. */
  calm:number
  /** How long to wait after the next change. Doubles each time, so that what often changes is left alone. */
  wait:number
  cell:string
  /** The order it had when it got its square. */
  order:string
}
interface Copy {object:Item['object'];material:Material;group:object|null;clippingContext:object|null;count:number|undefined;instances:number|undefined}
interface Cell {
  key:string
  items:Copy[];drawn:Drawn[];groups:Map<object,unknown>;bundle:object|undefined
  /** The picture that last asked for shapes from here. */
  asked:number;next:Item[]
  /** What the recording has cost since it was made because the view has moved on, in draws. */
  owed:number
}
/** Lights and fog as a number, for shapes without shadows on them and with. They are the same for a whole picture. */
type Keys=[number|undefined,number|undefined]
interface View {lights:object;rests:WeakMap<Object3D,Rest>;cells:Map<string,Cell>;turn:number}

const at=new Sphere(),{onBeforeRender,onAfterRender}=Object3D.prototype
function cellOf({geometry,object,groupOrder,renderOrder}:Item,order:string){
  if(!geometry.boundingSphere)geometry.computeBoundingSphere()
  const {center:{x,z},radius}=at.copy(geometry.boundingSphere!).applyMatrix4(object.matrixWorld),size=groupOrder||renderOrder||radius>CELL/2?WIDE:CELL
  return [order,size,Math.floor(x/size),Math.floor(z/size)].join(' ')
}
/** Can a recording hold this at all? A set order may be there for a shape that ignores depth, so that stays with Three. */
const recordable=({object,material:m,groupOrder,renderOrder}:Item)=>(!groupOrder&&!renderOrder||m.depthTest&&m.depthWrite)&&!m.transparent&&!m.transmission&&!m.stencilWrite&&m.blending!==CustomBlending
  &&!object.isBatchedMesh&&!object.occlusionTest&&object.onBeforeRender===onBeforeRender&&object.onAfterRender===onAfterRender
const byShape=(a:Item,b:Item)=>a.object.id-b.object.id
const sameShape=(a:Copy,b:Item)=>a.object===b.object&&a.material===b.material&&a.group===b.group
  &&a.clippingContext===b.clippingContext&&a.count===b.object.count&&a.instances===b.geometry.instanceCount
/** Whether a recorded shape that Three did not list is only out of view or behind a house, where nobody can tell that it is drawn. */
function stands({object,material,count,instances}:Copy,camera:Camera,scene:Scene){
  const {layers}=object
  if(object.count!==count||(object.geometry as Item['geometry']|undefined)?.instanceCount!==instances||!material.visible||layers.mask&&!layers.test(camera.layers))return false
  let at:Object3D|null=object
  for(;at&&at!==scene;at=at.parent)if(!at.visible)return false
  return at===scene
}

/** Three prepares and encodes every draw again in every picture. This records the
 * draws of what stands still, a square of the city at a time, and lets WebGPU
 * repeat them. Three still decides what is in view, so nothing has to be told
 * when a tile comes, goes or hides: the square is then simply recorded again.
 * A shape that only leaves the view stays in the recording, and one that comes
 * into view is drawn beside it, until a new recording is cheaper than that.
 * Three's own `BundleGroup` draws all around the eye, misses such changes, and
 * is drawn after the glass, which then disappears. */
export class Recorder {
  /** Draws of this frame that came from a recording. */
  repeated=0
  /** Turn it off to compare. */
  on=true
  private readonly views=new WeakMap<Scene,WeakMap<Camera,WeakMap<object,View>>>()
  private readonly sorted:Item[]=[]
  /** Records that Three has ended, with their buffers. Another view may still have them in a recording. */
  private readonly ended=new WeakSet<Drawn>()
  constructor(private readonly host:Host){}

  private view(scene:Scene,camera:Camera,context:object,lights:object){
    let cameras=this.views.get(scene)
    if(!cameras)this.views.set(scene,cameras=new WeakMap())
    let contexts=cameras.get(camera)
    if(!contexts)cameras.set(camera,contexts=new WeakMap())
    let view=contexts.get(context)
    if(view?.lights!==lights)contexts.set(context,view={lights,rests:new WeakMap(),cells:new Map(),turn:0})
    return view!
  }
  /** Three had to prepare this shape again, so it does not stand still. */
  changed({object,context,camera}:Drawn,scene:Scene){
    const rest=this.views.get(scene)?.get(camera)?.get(context)?.rests.get(object)
    if(!rest)return
    if(rest.calm>600)rest.wait=CALM
    rest.calm=-rest.wait
    rest.wait=Math.min(rest.wait*2,600)
  }
  /** Three has ended this record. Its square must not keep it until somebody looks there again. */
  forget(drawn:Drawn&{scene:Scene}){
    const {object,context,camera,scene}=drawn
    this.ended.add(drawn)
    const view=this.views.get(scene)?.get(camera)?.get(context),cell=view?.rests.get(object)?.cell
    if(cell)view.cells.delete(cell)
  }
  /** Draw a sorted list. `direct` draws the way Three does. `spare` allows shapes that the list lacks because they are out of view. */
  draw(list:readonly Item[],camera:Camera,scene:Scene,lights:object,direct:(items:readonly Item[])=>void,spare=false){
    const {host}=this
    if((camera as ArrayCamera).isArrayCamera){
      // For several eyes in one, Three throws away what the recordings of other eyes read.
      this.views.delete(scene)
      return direct(list)
    }
    if(!this.on||list.length<few(spare)||scene.overrideMaterial||host._currentRenderBundle||list[0].material.transparent
      ||host._handleObjectFunction!==host._renderObjectDirect||host._currentRenderObjectFunction!==host.renderObject)return direct(list)
    const context=host._currentRenderContext,view=this.view(scene,camera,context,lights),turn=++view.turn
    const keys:Keys=[undefined,undefined]
    // Three has sorted by order. What has the same one is drawn together, before the next.
    for(let from=0,to=0;from<list.length;from=to){
      const {groupOrder,renderOrder}=list[from]
      while(to<list.length&&list[to].groupOrder===groupOrder&&list[to].renderOrder===renderOrder)to++
      this.drawOrder(list,from,to,camera,view,context,keys,direct,spare?scene:undefined)
    }
    if(turn%240===0)for(const [key,cell] of view.cells)if(cell.asked<turn-240)view.cells.delete(key)
  }
  /** Draw the part of a list that has one order. */
  private drawOrder(list:readonly Item[],from:number,to:number,camera:Camera,view:View,context:object,keys:Keys,direct:(items:readonly Item[])=>void,spare:Scene|undefined){
    const {host}=this,{turn}=view,order=list[from].groupOrder+' '+list[from].renderOrder
    const first:Item[]=[],near:Cell[]=[]
    for(let i=from;i<to;i++){
      const item=list[i]
      if(!recordable(item)){first.push(item);continue}
      let rest=view.rests.get(item.object)
      if(!rest)view.rests.set(item.object,rest={calm:-CALM,wait:CALM,cell:'',order})
      if(rest.order!==order){rest.order=order;rest.cell=''}
      if(++rest.calm<=0){rest.cell='';first.push(item);continue}
      const key=rest.cell||=cellOf(item,order)
      let cell=view.cells.get(key)
      if(!cell)view.cells.set(key,cell={key,items:[],drawn:[],groups:new Map(),bundle:undefined,asked:0,next:[],owed:0})
      if(!cell.next.length)near.push(cell)
      cell.next.push(item)
    }
    const ready:object[]=[],due:Cell[]=[],own=first.length,{sorted}=this
    for(const cell of near){
      sorted.length=0
      for(let i=0;i<cell.next.length;i++)sorted.push(cell.next[i])
      sorted.sort(byShape)
      const more=this.lacks(cell,sorted,camera,view,spare),{bundle}=cell,held=cell.items.length
      // What only passes the edge of the view would be recorded for nothing.
      const stays=(spare||more?.length===0)&&cell.asked===turn-1&&sorted.length>=few(spare)
      cell.asked=turn
      if(more)cell.owed+=more.length+UNSEEN*(held+more.length-sorted.length)
      const dear=cell.owed>held
      if(bundle&&more&&!dear&&this.refresh(cell,camera,keys)){
        due.push(cell)
        first.push(...more)
        continue
      }
      cell.bundle=undefined
      cell.owed=0
      cell.items=sorted.map(({object,material,group,clippingContext,geometry})=>
        ({object,material,group,clippingContext,count:object.count,instances:geometry.instanceCount}))
      if(stays&&(dear||!bundle))due.push(cell)
      else first.push(...cell.next)
    }
    sorted.length=0
    // Near ones first, so that they hide what is behind them.
    if(first.length>own)first.sort((a,b)=>a.z-b.z)
    if(first.length)direct(first)
    for(const cell of due){
      if(cell.bundle)this.count(cell)
      const {bundleGPU}=host.backend.get(cell.bundle??this.record(cell,context,direct)) as Recording
      if(bundleGPU)ready.push(bundleGPU)
    }
    for(const cell of near)cell.next.length=0
    if(ready.length)this.repeat(context,ready)
  }
  /** Which of these shapes are not among those of the square. Undefined if a shape of the square is not to be drawn, or not as it was. */
  private lacks({key,items}:Cell,sorted:readonly Item[],camera:Camera,view:View,spare:Scene|undefined){
    const more:Item[]=[]
    let i=0
    for(const own of items){
      while(i<sorted.length&&sorted[i].object.id<own.object.id)more.push(sorted[i++])
      if(sorted[i]?.object===own.object){
        if(!sameShape(own,sorted[i++]))return
      }else if(!spare||view.rests.get(own.object)?.cell!==key||!stands(own,camera,spare))return
    }
    while(i<sorted.length)more.push(sorted[i++])
    return spare||!more.length?more:undefined
  }
  /** Bring what the shaders read up to date, as Three does before each draw. False if the recording no longer fits. */
  private refresh({drawn,groups}:Cell,camera:Camera,keys:Keys){
    const {_nodes,_geometries,_bindings,backend}=this.host
    const fits=()=>{
      for(const [group,own] of groups)if((backend.get(group) as {group?:unknown}).group!==own)return false
      return true
    }
    // The bindings of what was disposed of are gone.
    if(!fits())return false
    let touched=false
    for(const d of drawn){
      if(this.ended.has(d))return false
      const {object}=d
      // Views with the same kind of target share these records, such as the street and its mirror in the sea.
      d.camera=camera
      // Three's look below finds other attributes in a geometry, but not another geometry.
      if(d.version!==d.material.version||d.geometry!==object.geometry||object.isInstancedMesh&&d.needsGeometryUpdate
        ||d.initialNodesCacheKey!==(keys[object.receiveShadow?1:0]??=d.getDynamicCacheKey())
        ||d.clippingContext&&d.clippingContext.cacheKey!==d.clippingContextCacheKey)return false
      const need=_nodes.needsRefresh(d)
      if(need===NONE)continue
      touched=true
      _nodes.updateBefore(d)
      if(need===ALL)_geometries.updateForRender(d)
      _nodes.updateForRender(d)
      if(need===ALL)_bindings.updateForRender(d)
      else _bindings.updateSharedForRender(d)
      _nodes.updateAfter(d)
      // Its buffers may be others now.
      if(need===ALL)return false
    }
    return !touched||fits()
  }
  /** Record a square and return it for this picture. It is kept only if it holds every shape. */
  private record(cell:Cell,context:object,direct:(items:readonly Item[])=>void){
    const {host}=this,{backend}=host,before=host._currentRenderBundle
    // Three asks the group whether it may skip its look at each shape. It may not.
    const bundle={bundleGroup:{static:false,version:0}},made=backend.get(bundle) as Recording
    made.renderObjects=[]
    made.version=0
    backend.beginBundle(context)
    host._currentRenderBundle=bundle
    try{direct(cell.next)}
    finally{
      host._currentRenderBundle=before
      backend.finishBundle(context,bundle)
    }
    // Three lowers the version when a shader is not ready, and hold.ts leaves shapes out.
    if(made.version!==0||made.renderObjects.length!==cell.next.length)return bundle
    cell.bundle=bundle
    cell.drawn=made.renderObjects
    cell.groups=new Map(cell.drawn.flatMap(d=>d.getBindings()).map(group=>[group,(backend.get(group) as {group?:unknown}).group]))
    return bundle
  }
  private count({drawn}:Cell){
    for(const d of drawn){
      const size=d.getDrawParameters()
      if(size)this.host.info.update(d.object,size.vertexCount,size.instanceCount)
    }
    this.repeated+=drawn.length
  }
  private repeat(context:object,ready:readonly object[]){
    const pass=this.host.backend.get(context) as {currentPass:{executeBundles(bundles:readonly object[]):void};currentSets:object}
    pass.currentPass.executeBundles(ready)
    // WebGPU forgets what was set before.
    pass.currentSets={attributes:{},bindingGroups:[],pipeline:null,index:null}
  }
}
