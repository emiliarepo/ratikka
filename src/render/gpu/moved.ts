import {REVISION,type BufferAttribute,type BufferGeometry,type Camera,type Material,type Matrix4,type Object3D,type Scene,type Texture} from 'three'
import {editionOf} from './nodes.js'

/** The version of Three whose steps `drawMoved` leaves out. Read them again before changing this. */
export const KNOWN='187'

interface Node {getUpdateType():string;getUpdateBeforeType():string;getUpdateAfterType():string}
interface Uniforms {isUniformBuffer?:boolean;isNodeUniformsGroup?:boolean;isStorageBuffer?:boolean;isSampledTexture?:boolean;isSampler?:boolean
  groupNode?:{updateType:string;shared:boolean};textureNode?:{value:Texture};texture?:Texture|null;version?:number
  updateRanges:unknown[];update():boolean;clearUpdateRanges():void}
interface State {updateNodes:Node[];updateBeforeNodes:Node[];updateAfterNodes:Node[];nodeAttributes:{node?:{attribute?:unknown}|null}[]}
interface Context {width:number;height:number;sampleCount:number;stateKey:string}
/** Three's own record of a draw. */
interface Drawn {object:Object3D;material:Material;context:Context;camera:Camera;drawRange:object;clippingContext:object|null;initialNodesCacheKey:number
  onDispose:(()=>void)|null;getDynamicCacheKey():number;getNodeBuilderState():State;getBindings():{bindings:Uniforms[]}[]}
type Shape=Object3D&{geometry:BufferGeometry;isInstancedMesh?:boolean;isBatchedMesh?:boolean;isSkinnedMesh?:boolean;isSprite?:boolean;count?:number;morphTargetInfluences?:unknown}
type Draw=(object:Shape,material:Material,scene:Scene,camera:Camera,lights:object,group:object|null,clipping:{cacheKey:string}|null,pass:string|null)=>void
/** The parts of Three's renderer that a draw goes through. */
export interface Steps {
  _renderObjectDirect:Draw;_currentRenderContext:Context;_currentRenderBundle:object|null;_currentSourceMaterial:Material|null
  _nodes:{nodeFrame:{renderId:number};needsRefresh(drawn:Drawn):number;getNodeFrameForRender(drawn:Drawn):{updateNode(node:Node):void}}
  _attributes:{disposeVersion:number};_pipelines:{isReady(drawn:Drawn):boolean}
  backend:{draw(drawn:Drawn,info:object):void;updateBinding(binding:Uniforms):void}
  info:object;getRenderTarget():object|null;getOutputRenderTarget():object|null
}

/** What a draw was made of when it last went through all of Three's steps. */
interface Known {
  drawn:Drawn;next:Known|undefined
  /** Undefined for what can change in ways that are not looked for here. */
  own:{state:State;nodes:Node[];uniforms:Uniforms[];pictures:Uniforms[]}|undefined
  scene:Scene;lights:object;version:number;epoch:number;look:number;shadow:boolean;flipped:boolean;dropped:number
  target:object|null;width:number;height:number;samples:number;kind:string
  geometry:BufferGeometry;names:string[];lists:BufferAttribute[];versions:number[];index:BufferAttribute|null;indexed:number
  place:Float64Array
}

/** All of a material that a pipeline is built for, and that Three compares in every draw. */
const LOOKS=['transparent','blending','premultipliedAlpha','blendSrc','blendDst','blendEquation','blendSrcAlpha','blendDstAlpha','blendEquationAlpha',
  'colorWrite','depthWrite','depthTest','depthFunc','stencilWrite','stencilFunc','stencilFail','stencilZFail','stencilZPass','stencilFuncMask','stencilWriteMask',
  'polygonOffset','polygonOffsetFactor','polygonOffsetUnits','side','alphaToCoverage','wireframe'] as const satisfies (keyof Material|'wireframe')[]
interface Look {turn:number;edition:number;values:unknown[]}

const flips=({elements:m}:Matrix4)=>m[0]*(m[5]*m[10]-m[6]*m[9])-m[4]*(m[1]*m[10]-m[2]*m[9])+m[8]*(m[1]*m[6]-m[2]*m[5])<0

/** Three looks up, compares and binds every draw anew, about 5 µs of script each, and
 * most of that finds nothing. This keeps the outcome and only fills in what a shape
 * has of its own: its place, and the numbers its shader reads from it or its material.
 * Everything else that may differ is compared first, and sends the draw through
 * all of Three's steps again. So does the first draw of each shader in a picture,
 * which brings up to date what all of them share, such as the eye and the lights.
 * `epoch` tells when textures were made anew, and `changed` hears of a shape that does not stand still. */
export function drawMoved(three:Steps,epoch:()=>number,changed:(drawn:object)=>void){
  const own={on:REVISION===KNOWN,shortened:0}
  const {_nodes,_pipelines,backend}=three,all=three._renderObjectDirect
  const known=new WeakMap<Object3D,Known>(),looks=new WeakMap<Material,Look>(),begun=new Set<State>()
  let turn=-1,target:object|null=null,keyed:({scene:Scene;lights:object;key:number}|undefined)[]=[],last:Drawn|undefined
  const {needsRefresh}=_nodes
  _nodes.needsRefresh=drawn=>{
    last=drawn
    return needsRefresh.call(_nodes,drawn)
  }

  function drop(drawn:Drawn){
    let before:Known|undefined
    for(let k=known.get(drawn.object);k;before=k,k=k.next){
      if(k.drawn!==drawn)continue
      if(before)before.next=k.next
      else if(k.next)known.set(drawn.object,k.next)
      else known.delete(drawn.object)
      return
    }
  }
  /** A number that changes with any setting of the material that asks for another pipeline. */
  function lookOf(material:Material){
    let look=looks.get(material)
    if(!look)looks.set(material,look={turn:-1,edition:0,values:[]})
    if(look.turn===turn)return look.edition
    look.turn=turn
    const all=material as unknown as Record<string,unknown>
    for(let i=0;i<LOOKS.length;i++)if(look.values[i]!==all[LOOKS[i]]){
      look.values[i]=all[LOOKS[i]]
      look.edition++
    }
    return look.edition
  }
  /** Three's key of the lights, the fog and the surroundings. One picture has few. */
  function keyOf(drawn:Drawn,scene:Scene,lights:object,shadow:boolean){
    const at=shadow?1:0,k=keyed[at]
    if(k?.scene===scene&&k.lights===lights)return k.key
    const key=drawn.getDynamicCacheKey()
    keyed[at]={scene,lights,key}
    return key
  }
  function partsOf(drawn:Drawn,{geometry}:Shape):Known['own']{
    const state=drawn.getNodeBuilderState(),bindings=drawn.getBindings().flatMap(group=>group.bindings)
    const separate=bindings.filter(b=>!b.groupNode?.shared)
    if(geometry.indirect||Object.values(geometry.attributes).some(a=>'isInterleavedBufferAttribute' in a)
      ||state.nodeAttributes.some(({node})=>node?.attribute)
      ||state.updateBeforeNodes.some(node=>node.getUpdateBeforeType()==='object')||state.updateAfterNodes.some(node=>node.getUpdateAfterType()==='object')
      ||bindings.some(b=>b.isStorageBuffer||!b.isNodeUniformsGroup&&!b.isSampledTexture&&!b.isSampler&&!b.groupNode?.shared)
      ||separate.some(b=>b.groupNode?.updateType!=='object'))return undefined
    return {state,nodes:state.updateNodes.filter(node=>node.getUpdateType()==='object'),
      uniforms:separate.filter(b=>b.isNodeUniformsGroup),pictures:bindings.filter(b=>b.isSampledTexture||b.isSampler)}
  }
  /** Keep what the draw that just went through all the steps was made of. */
  function keep(k:Known|undefined,object:Shape,scene:Scene,lights:object){
    const drawn=last
    if(!drawn||drawn.object!==object)return
    const {geometry}=object,{context,material}=drawn
    if(!_pipelines.isReady(drawn))return
    if(!k||k.drawn!==drawn){
      if(k)drop(k.drawn)
      k={drawn,own:partsOf(drawn,object),next:known.get(object),place:new Float64Array(16)} as Known
      known.set(object,k)
      const {onDispose}=drawn
      drawn.onDispose=()=>{
        drop(drawn)
        onDispose?.call(drawn)
      }
    }
    if(!k.own)return
    k.own.state=drawn.getNodeBuilderState()
    begun.add(k.own.state)
    k.scene=scene;k.lights=lights
    k.version=material.version;k.epoch=epoch();k.look=lookOf(material)
    k.shadow=object.receiveShadow;k.flipped=flips(object.matrixWorld);k.dropped=three._attributes.disposeVersion
    k.target=target;k.width=context.width;k.height=context.height;k.samples=context.sampleCount;k.kind=context.stateKey
    if(k.geometry!==geometry)k.names=Object.keys(geometry.attributes)
    k.geometry=geometry
    k.lists=k.names.map(name=>geometry.attributes[name] as BufferAttribute)
    k.versions=k.lists.map(list=>list?.version)
    k.index=geometry.index;k.indexed=geometry.index?.version??0
    k.place.set(object.matrixWorld.elements)
  }
  /** Is this the draw we know, apart from the place and the numbers of the shape? */
  function same(k:Known,{geometry,matrixWorld,receiveShadow}:Shape,material:Material,scene:Scene,lights:object,context:Context){
    if(k.scene!==scene||k.lights!==lights||k.geometry!==geometry||k.version!==material.version||k.epoch!==epoch()||k.shadow!==receiveShadow
      ||k.target!==target||k.width!==context.width||k.height!==context.height||k.samples!==context.sampleCount||k.kind!==context.stateKey
      ||k.dropped!==three._attributes.disposeVersion||k.look!==lookOf(material)||k.index!==geometry.index||geometry.index&&k.indexed!==geometry.index.version)return false
    const {names,lists,versions}=k
    for(let i=0;i<names.length;i++){
      const list=geometry.attributes[names[i]] as BufferAttribute
      if(list!==lists[i]||list.version!==versions[i])return false
    }
    if(keyOf(k.drawn,scene,lights,receiveShadow)!==k.drawn.initialNodesCacheKey)return false
    return flips(matrixWorld)===k.flipped
  }
  function still({place}:Known,{matrixWorld:{elements}}:Shape){
    for(let i=0;i<16;i++)if(place[i]!==elements[i])return false
    return true
  }
  /** Fill in what is the shape's own and draw. False if a picture has changed, for which only Three knows what to do. */
  function short({drawn,own:parts,place}:Known,{geometry,matrixWorld}:Shape,camera:Camera){
    const {nodes,uniforms,pictures}=parts!
    drawn.camera=camera
    place.set(matrixWorld.elements)
    const frame=_nodes.getNodeFrameForRender(drawn)
    for(const node of nodes)frame.updateNode(node)
    for(const p of pictures)if(p.textureNode&&p.texture!==p.textureNode.value||p.version!==p.texture?.version)return false
    let moved=false
    for(const list of uniforms){
      if(!list.update())continue
      moved=true
      backend.updateBinding(list)
      if(list.updateRanges.length)list.clearUpdateRanges()
    }
    if(moved)changed(drawn)
    drawn.drawRange=geometry.drawRange
    own.shortened++
    backend.draw(drawn,three.info)
    return true
  }

  if(own.on)three._renderObjectDirect=(object,material,scene,camera,lights,group,clipping,pass)=>{
    const {renderId}=_nodes.nodeFrame
    if(renderId!==turn){
      turn=renderId
      begun.clear()
      keyed=[]
    }
    target=three.getRenderTarget()??three.getOutputRenderTarget()
    // Only a plain shape with a material of its own. Three swaps the settings of an override for every shape.
    const plain=own.on&&!group&&!clipping?.cacheKey&&!pass&&!three._currentRenderBundle&&!three._currentSourceMaterial&&!('isArrayCamera' in camera)
      &&!object.isInstancedMesh&&!object.isBatchedMesh&&!object.isSkinnedMesh&&!object.isSprite&&!(object.count!>1)&&!object.morphTargetInfluences
    let k:Known|undefined
    if(plain){
      const context=three._currentRenderContext
      k=known.get(object)
      while(k&&(k.drawn.material!==material||k.drawn.context!==context))k=k.next
      if(k?.own&&k.drawn.clippingContext===clipping&&begun.has(k.own.state)){
        // Three passes over what is steady and stands still, which costs less than to look up its numbers.
        if(editionOf(material)!==undefined&&still(k,object)){
          all.call(three,object,material,scene,camera,lights,group,clipping,pass)
          return
        }
        if(same(k,object,material,scene,lights,context)&&short(k,object,camera))return
      }
    }
    last=undefined
    all.call(three,object,material,scene,camera,lights,group,clipping,pass)
    if(plain&&(!k||k.own))keep(k,object,scene,lights)
  }
  return own
}
