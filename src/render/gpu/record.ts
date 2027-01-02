import {CustomBlending,Object3D,Sphere,type ArrayCamera,type BufferGeometry,type Camera,type Material,type Scene} from 'three'
import {isStaticDrawable} from './still.js'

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
/** Frozen static meshes never move, so they can be recorded as soon as they appear twice. */
const STATIC_CALM=0
/** What a recorded shape that is out of view costs, as a share of a draw that Three prepares. */
const UNSEEN=.5

interface Rest {
  /** Pictures since Three last had to prepare the shape again. Negative after a change. */
  calm:number
  /** How long to wait after the next change. Doubles each time, so that what often changes is left alone. */
  wait:number
  cell:string
  /** The order it had when it got its square. */
  groupOrder:number
  renderOrder:number
}
interface Copy {object:Item['object'];material:Material;group:object|null;clippingContext:object|null;count:number|undefined;instances:number|undefined}
interface Cell {
  key:string
  items:Copy[];drawn:Drawn[]
  /** Interleaved [bindingGroup, gpuGroup] pairs checked by `fits`. */
  groups:unknown[]
  /** Interleaved [vertexCount, instanceCount] cached at record time (-1 when null). */
  counts:number[]
  bundle:object|undefined
  /** The picture that last asked for shapes from here. */
  asked:number;next:Item[]
  /** Nearest clip depth among this frame's items in `next`, for front-to-back bundle order. */
  z:number
  /** What the recording has cost since it was made because the view has moved on, in draws. */
  owed:number
}
/** Lights and fog as a number, for shapes without shadows on them and with. They are the same for a whole picture. */
type Keys=[number|undefined,number|undefined]
interface View {lights:object;rests:WeakMap<Object3D,Rest>;cells:Map<string,Cell>;turn:number}

const at=new Sphere(),{onBeforeRender,onAfterRender}=Object3D.prototype
function cellOf(item:Item){
  const {geometry,object,groupOrder,renderOrder}=item
  if(!geometry.boundingSphere)geometry.computeBoundingSphere()
  const {center:{x,z},radius}=at.copy(geometry.boundingSphere!).applyMatrix4(object.matrixWorld),size=groupOrder||renderOrder||radius>CELL/2?WIDE:CELL
  return `${groupOrder} ${renderOrder} ${holed(item)} ${size} ${Math.floor(x/size)} ${Math.floor(z/size)}`
}
/** Can a recording hold this at all? A set order may be there for a shape that ignores depth, so that stays with Three. */
const recordable=({object,material:m,groupOrder,renderOrder}:Item)=>(!groupOrder&&!renderOrder||m.depthTest&&m.depthWrite)&&!m.transparent&&!m.transmission&&!m.stencilWrite&&m.blending!==CustomBlending
  &&!object.isBatchedMesh&&!object.occlusionTest&&object.onBeforeRender===onBeforeRender&&object.onAfterRender===onAfterRender
type Cut=Material&{alphaHash?:boolean;maskNode?:object|null;alphaTestNode?:object|null}
const cut=(m:Cut)=>m.alphaTest>0||!!m.alphaHash||!!m.maskNode||!!m.alphaTestNode
/** Whether a shader may leave points of this shape out. The card only knows once it has worked the point out, so it cannot skip one that something will stand before. */
const holed=({object}:Item)=>{
  const {material}=object as Item['object']&{material?:Cut|Cut[]}
  return Array.isArray(material)?material.some(cut):!!material&&cut(material)
}
const byShape=(a:Item,b:Item)=>a.object.id-b.object.id
const byZ=(a:Item,b:Item)=>a.z-b.z
const cellByZ=(a:Cell,b:Cell)=>a.z-b.z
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
  private readonly partsBuf:Item[]=[]
  private readonly sorted:Item[]=[]
  private readonly firstBuf:Item[]=[]
  private readonly nearBuf:Cell[]=[]
  private readonly readyBuf:object[]=[]
  private readonly dueBuf:Cell[]=[]
  private readonly moreBuf:Item[]=[]
  private readonly keysBuf:Keys=[undefined,undefined]
  private depth=0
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
    const nested=this.depth++>0
    const keys:Keys=nested?[undefined,undefined]:this.keysBuf
    keys[0]=undefined;keys[1]=undefined
    const parts:Item[]=nested?[]:this.partsBuf
    try{
      // Three has sorted by order. What has the same one is drawn together, before the next.
      for(let from=0,to=0;from<list.length;from=to){
        const {groupOrder,renderOrder}=list[from]
        while(to<list.length&&list[to].groupOrder===groupOrder&&list[to].renderOrder===renderOrder)to++
        // First all that is solid. It covers much of the ground, of leaves and of house fronts, and those are worked out in full unless it is there before them.
        parts.length=0
        for(let i=from;i<to;i++)if(!holed(list[i]))parts.push(list[i])
        const solid=parts.length
        if(solid<to-from)for(let i=from;i<to;i++)if(holed(list[i]))parts.push(list[i])
        if(solid)this.drawOrder(parts,0,solid,camera,view,context,keys,direct,spare?scene:undefined,nested)
        if(solid<parts.length)this.drawOrder(parts,solid,parts.length,camera,view,context,keys,direct,spare?scene:undefined,nested)
      }
      if(turn%240===0)for(const [key,cell] of view.cells)if(cell.asked<turn-240)view.cells.delete(key)
    }finally{
      if(!nested)parts.length=0
      this.depth--
    }
  }
  /** Draw the part of a list that has one order. */
  private drawOrder(list:readonly Item[],from:number,to:number,camera:Camera,view:View,context:object,keys:Keys,direct:(items:readonly Item[])=>void,spare:Scene|undefined,nested:boolean){
    const {host}=this,{turn}=view
    const {groupOrder,renderOrder}=list[from]
    const sorted:Item[]=nested?[]:this.sorted
    const first:Item[]=nested?[]:this.firstBuf
    const near:Cell[]=nested?[]:this.nearBuf
    const ready:object[]=nested?[]:this.readyBuf
    const due:Cell[]=nested?[]:this.dueBuf
    const moreBuf:Item[]=nested?[]:this.moreBuf
    first.length=0;near.length=0;ready.length=0;due.length=0
    try{
      for(let i=from;i<to;i++){
        const item=list[i]
        if(!recordable(item)){first.push(item);continue}
        let rest=view.rests.get(item.object)
        if(!rest){
          const wait=isStaticDrawable(item.object)?STATIC_CALM:CALM
          view.rests.set(item.object,rest={calm:-wait,wait,cell:'',groupOrder,renderOrder})
        }
        if(rest.groupOrder!==groupOrder||rest.renderOrder!==renderOrder){rest.groupOrder=groupOrder;rest.renderOrder=renderOrder;rest.cell=''}
        if(++rest.calm<=0){rest.cell='';first.push(item);continue}
        const key=rest.cell||=cellOf(item)
        let cell=view.cells.get(key)
        if(!cell)view.cells.set(key,cell={key,items:[],drawn:[],groups:[],counts:[],bundle:undefined,asked:0,next:[],z:0,owed:0})
        if(!cell.next.length){
          near.push(cell)
          cell.z=item.z
        }else if(item.z<cell.z)cell.z=item.z
        cell.next.push(item)
      }
      const own=first.length
      for(let ni=0;ni<near.length;ni++){
        const cell=near[ni],next=cell.next,nLen=next.length
        sorted.length=nLen
        let ordered=true,prevId=-Infinity
        for(let i=0;i<nLen;i++){
          const it=next[i],id=it.object.id
          sorted[i]=it
          if(id<prevId)ordered=false
          prevId=id
        }
        if(!ordered){
          if(nLen<=16){
            for(let a=1;a<nLen;a++){
              const cur=sorted[a],cid=cur.object.id
              let b=a-1
              while(b>=0&&sorted[b].object.id>cid){sorted[b+1]=sorted[b];b--}
              sorted[b+1]=cur
            }
          }else sorted.sort(byShape)
        }
        const more=this.lacks(cell,sorted,camera,view,spare,moreBuf),{bundle}=cell,held=cell.items.length
        // What only passes the edge of the view would be recorded for nothing.
        const stays=(spare||more?.length===0)&&cell.asked===turn-1&&nLen>=few(spare)
        cell.asked=turn
        if(more)cell.owed+=more.length+UNSEEN*(held+more.length-nLen)
        const dear=cell.owed>held
        if(bundle&&more&&!dear&&this.refresh(cell,camera,keys)){
          due.push(cell)
          for(let mi=0;mi<more.length;mi++)first.push(more[mi])
          continue
        }
        cell.bundle=undefined
        cell.owed=0
        const copies:Copy[]=new Array(nLen)
        for(let i=0;i<nLen;i++){
          const {object,material,group,clippingContext,geometry}=sorted[i]
          copies[i]={object,material,group,clippingContext,count:object.count,instances:geometry.instanceCount}
        }
        cell.items=copies
        if(stays&&(dear||!bundle))due.push(cell)
        else for(let i=0;i<nLen;i++)first.push(next[i])
      }
      sorted.length=0
      // Near ones first, so that they hide what is behind them. Interleave direct draws and
      // recorded squares by depth so far dynamic shapes never draw ahead of nearer bundles.
      if(first.length>own)first.sort(byZ)
      if(due.length>1)due.sort(cellByZ)
      let fi=0,di=0
      while(fi<first.length||di<due.length){
        if(di>=due.length||(fi<first.length&&first[fi].z<=due[di].z)){
          const start=fi++
          while(fi<first.length&&(di>=due.length||first[fi].z<=due[di].z))fi++
          direct(start===0&&fi===first.length?first:first.slice(start,fi))
        }else{
          ready.length=0
          while(di<due.length&&(fi>=first.length||due[di].z<first[fi].z)){
            const cell=due[di++]
            if(cell.bundle)this.count(cell)
            const {bundleGPU}=host.backend.get(cell.bundle??this.record(cell,context,direct)) as Recording
            if(bundleGPU)ready.push(bundleGPU)
          }
          if(ready.length)this.repeat(context,ready)
        }
      }
    }finally{
      for(let ni=0;ni<near.length;ni++)near[ni].next.length=0
      if(!nested){
        sorted.length=0;first.length=0;near.length=0;ready.length=0;due.length=0;moreBuf.length=0
      }
    }
  }
  /** Which of these shapes are not among those of the square. Undefined if a shape of the square is not to be drawn, or not as it was. */
  private lacks({key,items}:Cell,sorted:readonly Item[],camera:Camera,view:View,spare:Scene|undefined,more:Item[]){
    more.length=0
    let i=0
    for(let j=0;j<items.length;j++){
      const own=items[j],ownId=own.object.id
      while(i<sorted.length&&sorted[i].object.id<ownId)more.push(sorted[i++])
      if(i<sorted.length&&sorted[i].object===own.object){
        if(!sameShape(own,sorted[i++]))return
      }else if(!spare||view.rests.get(own.object)?.cell!==key||!stands(own,camera,spare))return
    }
    while(i<sorted.length)more.push(sorted[i++])
    return spare||!more.length?more:undefined
  }
  private fits(groups:readonly unknown[]){
    const {backend}=this.host
    for(let i=0;i<groups.length;i+=2)if((backend.get(groups[i] as object) as {group?:unknown}).group!==groups[i+1])return false
    return true
  }
  /** Bring what the shaders read up to date, as Three does before each draw. False if the recording no longer fits. */
  private refresh({drawn,groups}:Cell,camera:Camera,keys:Keys){
    const {_nodes,_geometries,_bindings}=this.host
    // The bindings of what was disposed of are gone.
    if(!this.fits(groups))return false
    let touched=false
    for(let i=0;i<drawn.length;i++){
      const d=drawn[i]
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
    return !touched||this.fits(groups)
  }
  /** Record a square and return it for this picture. It is kept only if it holds every shape. */
  private record(cell:Cell,context:object,direct:(items:readonly Item[])=>void){
    const {host}=this,{backend}=host,before=host._currentRenderBundle
    // Record nearest shapes first so Early-Z rejects distant heavy shaders inside the cell.
    if(cell.next.length>1)cell.next.sort(byZ)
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
    const seen=new Set<object>(),groups:unknown[]=[],counts:number[]=[]
    for(let i=0;i<cell.drawn.length;i++){
      const d=cell.drawn[i],bindings=d.getBindings()
      for(let j=0;j<bindings.length;j++){
        const g=bindings[j]
        if(seen.has(g))continue
        seen.add(g)
        groups.push(g,(backend.get(g) as {group?:unknown}).group)
      }
      const size=d.getDrawParameters()
      if(size)counts.push(size.vertexCount,size.instanceCount)
      else counts.push(-1,0)
    }
    cell.groups=groups
    cell.counts=counts
    return bundle
  }
  private count({drawn,counts}:Cell){
    const {info}=this.host
    for(let i=0;i<drawn.length;i++){
      const vc=counts[i*2]
      if(vc>=0)info.update(drawn[i].object,vc,counts[i*2+1])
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
