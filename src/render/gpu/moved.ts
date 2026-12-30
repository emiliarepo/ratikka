import {DynamicDrawUsage,REVISION,type BufferAttribute,type BufferGeometry,type Camera,type InterleavedBufferAttribute,type Material,type Matrix4,type Object3D,type RenderTarget,type Scene,type Texture} from 'three'
import {editionOf} from './nodes.js'

/** The version of Three whose steps `drawMoved` leaves out. Read them again before changing this. */
export const KNOWN='188'

interface Node {getUpdateType():string;getUpdateBeforeType():string;getUpdateAfterType():string}
interface Uniforms {isUniformBuffer?:boolean;isNodeUniformsGroup?:boolean;isSampledTexture?:boolean;isSampler?:boolean
  groupNode?:{updateType:string|null;shared:boolean};textureNode?:{value:Texture};texture?:Texture|null;version?:number;generation?:number|null
  updateRanges:unknown[];update():boolean;clearUpdateRanges():void}
interface State {updateNodes:Node[];updateBeforeNodes:Node[];updateAfterNodes:Node[];nodeAttributes:{node?:Listed|null}[]}
/** What a shader reads from a list. A reference finds it on the shape that is drawn. */
interface Listed {attribute?:unknown;getObjectAttribute(object:Object3D):BufferAttribute|InterleavedBufferAttribute|null|undefined}
type Attribute=BufferAttribute|InterleavedBufferAttribute
type Numbers=BufferAttribute|InterleavedBufferAttribute['data']
/** Several attributes can lie in one list, which has the version. */
const listOf=(a:Attribute):Numbers=>'data' in a?a.data:a
/** Three's own record of a draw. */
interface Drawn {object:Object3D;material:Material;context:object;camera:Camera;lightsNode:object;drawRange:object;/** The short way filled in values that Three has not looked at. */ahead?:boolean
  initialNodesCacheKey:number;getDynamicCacheKey():number
  onDispose:(()=>void)|null;getNodeBuilderState():State;getMonitor():{hasNode:boolean;renderId:number};getBindings():{bindings:Uniforms[]}[]}
type Shape=Object3D&{geometry:BufferGeometry;instanceMatrix?:BufferAttribute;instanceColor?:BufferAttribute|null}
type Draw=(object:Shape,material:Material,scene:Scene,camera:Camera,lights:object,group:object|null,clipping:{cacheKey:string}|null,pass:string|null)=>void
/** The parts of Three's renderer that a draw goes through. */
export interface Steps {
  _renderObjectDirect:Draw;_currentRenderContext:object;_currentRenderBundle:object|null;_currentSourceMaterial:Material|null
  _nodes:{nodeFrame:{renderId:number};needsRefresh(drawn:Drawn):number;getNodeFrameForRender(drawn:Drawn):{updateNode(node:Node):void}
    updateBefore(drawn:Drawn):void;updateForRender(drawn:Drawn):void;updateAfter(drawn:Drawn):void}
  _bindings:{updateForRender(drawn:Drawn):void}
  _objects:{get(object:Shape,material:Material,scene:Scene,camera:Camera,lights:object,context:object,clipping:object|null,pass:string|null):Drawn}
  _textures:{get(texture:Texture):{version?:number;generation?:number}};_attributes:{disposeVersion:number;update(list:BufferAttribute,kind:number):void}
  backend:{draw(drawn:Drawn,info:object):void;updateBinding(binding:Uniforms):void}
  info:object;getRenderTarget():RenderTarget|null;getOutputRenderTarget():RenderTarget|null
}

/** What a draw was made of when it last went through all of Three's steps. */
interface Known {
  drawn:Drawn;next:Known|undefined
  /** What it was drawn with. */
  pipeline:object
  /** Undefined for what can change in ways that are not looked for here. */
  own:{state:State;nodes:Node[];uniforms:Uniforms[];pictures:Uniforms[]}|undefined
  version:number;look:number;shadow:boolean;flipped:boolean;dropped:number;surface:string
  geometry:BufferGeometry;names:string[];attributes:Attribute[];lists:Numbers[];versions:number[];index:BufferAttribute|null;indexed:number
  place:Float64Array
  /** The places and colours of a repeated shape, which lie in lists of its own. */
  spots:BufferAttribute|undefined;tints:BufferAttribute|null|undefined;spotted:number;tinted:number
  /** Three takes it through all of its steps in every picture, as its material or its lists may change at any time. */
  restless:boolean
}

/** All of a material that a pipeline is built for, and that Three compares in every draw. */
const LOOKS=['transparent','blending','premultipliedAlpha','blendSrc','blendDst','blendEquation','blendSrcAlpha','blendDstAlpha','blendEquationAlpha',
  'colorWrite','depthWrite','depthTest','depthFunc','stencilWrite','stencilFunc','stencilFail','stencilZFail','stencilZPass','stencilFuncMask','stencilWriteMask',
  'polygonOffset','polygonOffsetFactor','polygonOffsetUnits','side','alphaToCoverage','wireframe'] as const satisfies (keyof Material|'wireframe')[]
/** Two of Three's own marks. */
const ALL=2,VERTEX=1
interface Look {turn:number;edition:number;values:unknown[]}

const flips=({elements:m}:Matrix4)=>m[0]*(m[5]*m[10]-m[6]*m[9])-m[4]*(m[1]*m[10]-m[2]*m[9])+m[8]*(m[1]*m[6]-m[2]*m[5])<0

/** Three looks up, compares and binds every draw anew, about 5 µs of script each, and
 * most of that finds nothing. This keeps the outcome and only fills in what a shape
 * has of its own: its place, and the numbers its shader reads from it or its material.
 * Everything else that may differ is compared first, and sends the draw through
 * all of Three's steps again. The first draw of each shader in a picture also
 * brings up to date what all of them share, such as the eye and the lights.
 * Three keeps a shader for each set of lights, fog, shadows and kind of target. One that
 * is in use in this picture therefore fits all of these, and only the first draw looks at them.
 * `changed` hears of a shape that does not stand still. `built` gives the pipeline of a draw,
 * or nothing while its shader is being built, and does not count those. */
export function drawMoved(three:Steps,changed:(drawn:object)=>void,built:(drawn:object)=>object|undefined){
  const own={on:REVISION===KNOWN,shortened:0,led:0,kept:0}
  const {_nodes,_bindings,backend}=three,all=three._renderObjectDirect
  const known=new WeakMap<Object3D,Known>(),looks=new WeakMap<Material,Look>(),begun=new Set<State>()
  /** What Three makes of the lights, fog and shadows of this picture, for shapes without shadows on them, with, and for shadows. */
  const keys:number[]=[]
  let turn=-1,surface='',lit:object|undefined
  const {needsRefresh}=_nodes
  _nodes.needsRefresh=drawn=>{
    const need=needsRefresh.call(_nodes,drawn)
    // Things may be as Three last saw them, but not as they were last drawn.
    if(!drawn.ahead)return need
    drawn.ahead=false
    return ALL
  }

  /** Begin anew with each picture, also after one that was drawn inside another. */
  function enter(){
    const {renderId}=_nodes.nodeFrame
    if(renderId===turn)return
    turn=renderId
    begun.clear()
    lit=undefined
    // The rest that a pipeline needs to know about a target is in Three's context.
    const target=three.getRenderTarget()??three.getOutputRenderTarget(),depth=target?.depthTexture
    surface=[target?.texture?.colorSpace,depth?.format,depth?.type].join()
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
  function partsOf(drawn:Drawn,object:Shape):Known['own']{
    const {geometry,instanceMatrix,instanceColor}=object
    const state=drawn.getNodeBuilderState(),bindings=drawn.getBindings().flatMap(group=>group.bindings)
    const separate=bindings.filter(b=>!b.groupNode?.shared)
    // The bones lie in a picture that Three fills anew as it looks at the shape.
    if('isSkinnedMesh' in object||geometry.indirect
      ||state.nodeAttributes.some(({node})=>{
        if(!node?.attribute)return false
        const list=node.getObjectAttribute(object),whole=list&&listOf(list)
        return whole!==instanceMatrix&&whole!==instanceColor
      })
      ||state.updateBeforeNodes.some(node=>node.getUpdateBeforeType()==='object')||state.updateAfterNodes.some(node=>node.getUpdateAfterType()==='object')
      ||bindings.some(b=>!b.isNodeUniformsGroup&&!b.isSampledTexture&&!b.isSampler&&!b.groupNode?.shared)
      // Three brings other groups up to date only when it is told to.
      ||separate.some(b=>b.groupNode?.updateType!=='object'))return undefined
    return {state,nodes:state.updateNodes.filter(node=>node.getUpdateType()==='object'),
      uniforms:separate.filter(b=>b.isNodeUniformsGroup),pictures:bindings.filter(b=>b.isSampledTexture||b.isSampler)}
  }
  /** Keep what the draw that just went through all the steps was made of. */
  function keep(k:Known|undefined,drawn:Drawn,object:Shape){
    const {geometry}=object,{material}=drawn
    const pipeline=built(drawn)
    if(!pipeline)return
    if(!k||k.drawn!==drawn){
      if(k)drop(k.drawn)
      k={drawn,own:partsOf(drawn,object),next:known.get(object),place:new Float64Array(16)} as Known
      known.set(object,k)
      own.kept++
      const {onDispose}=drawn
      drawn.onDispose=()=>{
        drop(drawn)
        onDispose?.call(drawn)
      }
    }
    if(!k.own)return
    begun.add(k.own.state)
    k.pipeline=pipeline
    k.version=material.version;k.look=lookOf(material);k.surface=surface
    k.shadow=object.receiveShadow;k.flipped=flips(object.matrixWorld);k.dropped=three._attributes.disposeVersion
    k.geometry=geometry
    k.names=Object.keys(geometry.attributes)
    k.attributes=Object.values(geometry.attributes)
    k.lists=k.attributes.map(listOf)
    k.versions=k.lists.map(list=>list.version)
    k.index=geometry.index;k.indexed=geometry.index?.version??0
    k.place.set(object.matrixWorld.elements)
    k.spots=object.instanceMatrix;k.tints=object.instanceColor
    k.spotted=k.spots?.version??0;k.tinted=k.tints?.version??0
    k.restless=drawn.getMonitor().hasNode||[k.spots,k.tints].some(list=>list?.usage===DynamicDrawUsage)
  }
  /** Is this the draw we know, apart from the place and the numbers of the shape? What changed may have changed back
   * before its shader was built. Three then has another pipeline for it, and a browser throws at one that is not ready. */
  function same(k:Known,{geometry,matrixWorld,receiveShadow,instanceMatrix,instanceColor}:Shape,material:Material){
    if(k.geometry!==geometry||k.version!==material.version||k.shadow!==receiveShadow||k.surface!==surface||k.look!==lookOf(material)
      ||k.spots!==instanceMatrix||k.tints!==instanceColor
      ||k.pipeline!==built(k.drawn)||k.dropped!==three._attributes.disposeVersion||k.index!==geometry.index||geometry.index&&k.indexed!==geometry.index.version)return false
    const {names,attributes,lists,versions}=k
    for(let i=0;i<names.length;i++){
      const own=geometry.attributes[names[i]] as Attribute|undefined
      if(!own||own!==attributes[i]||listOf(own)!==lists[i]||lists[i].version!==versions[i])return false
    }
    return flips(matrixWorld)===k.flipped
  }
  /** Is the shape where it was the last time? */
  function still({place}:Known,{matrixWorld:{elements}}:Shape){
    for(let i=0;i<16;i++)if(place[i]!==elements[i]){
      place.set(elements)
      return false
    }
    return true
  }
  /** Bring the lists of a repeated shape and the numbers of its own up to date. True if a recording cannot hold it. */
  function fill(k:Known){
    const {own:parts,spots,tints}=k
    // A recording cannot hold what Three looks at every time.
    let moved=k.restless
    if(spots&&spots.version!==k.spotted){
      three._attributes.update(spots,VERTEX)
      k.spotted=spots.version
    }
    if(tints&&tints.version!==k.tinted){
      three._attributes.update(tints,VERTEX)
      k.tinted=tints.version
    }
    for(const list of parts!.uniforms){
      if(!list.update())continue
      moved=true
      backend.updateBinding(list)
      if(list.updateRanges.length)list.clearUpdateRanges()
    }
    return moved
  }
  /** Is this shader still the one for the lights, fog and shadows of this picture? */
  function fits({drawn}:Known,{receiveShadow}:Shape,camera:Camera,lights:object){
    if(drawn.lightsNode!==lights)return false
    if(lit!==lights){lit=lights;keys.length=0}
    drawn.camera=camera
    return drawn.initialNodesCacheKey===(keys['isShadowPassMaterial' in drawn.material?2:receiveShadow?1:0]??=drawn.getDynamicCacheKey())
  }
  /** The first draw of a shader in this picture. It leaves out how Three finds its record and looks through it for changes. */
  function lead(k:Known,{geometry}:Shape){
    const {drawn}=k
    drawn.ahead=true
    _nodes.updateBefore(drawn)
    // A reflection may have been drawn in between.
    enter()
    _nodes.updateForRender(drawn)
    const moved=fill(k)
    _bindings.updateForRender(drawn)
    // Three need not do this again for the next one.
    drawn.getMonitor().renderId=turn
    begun.add(k.own!.state)
    if(moved)changed(drawn)
    drawn.drawRange=geometry.drawRange
    own.led++
    backend.draw(drawn,three.info)
    _nodes.updateAfter(drawn)
  }
  /** Fill in what is the shape's own and draw. False if a picture has changed, for which only Three knows what to do. */
  function short(k:Known,{geometry}:Shape,camera:Camera){
    const {drawn,own:parts}=k,{nodes,pictures}=parts!
    drawn.camera=camera
    drawn.ahead=true
    const frame=_nodes.getNodeFrameForRender(drawn)
    for(const node of nodes)frame.updateNode(node)
    for(const p of pictures){
      const {texture}=p
      if(p.textureNode&&texture!==p.textureNode.value)return false
      if(p.version===texture?.version)continue
      // The lamps are painted anew in every picture. Once an earlier draw has sent that to
      // the same texture on the graphics card, there is nothing left to do for this shape.
      const sent=texture&&three._textures.get(texture)
      if(!sent||sent.version!==texture.version||sent.generation!==p.generation)return false
      p.version=texture.version
    }
    if(fill(k))changed(drawn)
    drawn.drawRange=geometry.drawRange
    own.shortened++
    backend.draw(drawn,three.info)
    return true
  }

  if(own.on)three._renderObjectDirect=(object,material,scene,camera,lights,group,clipping,pass)=>{
    enter()
    // Only a plain shape with a material of its own. Three swaps the settings of an override for every shape.
    const plain=own.on&&!group&&!clipping?.cacheKey&&!pass&&!three._currentRenderBundle&&!three._currentSourceMaterial
    let k:Known|undefined
    if(plain){
      const context=three._currentRenderContext
      k=known.get(object)
      while(k&&(k.drawn.material!==material||k.drawn.context!==context))k=k.next
      if(k?.own){
        const first=!begun.has(k.own.state)
        // Three passes over what is steady and stands still, which costs less than to look up its numbers.
        if(editionOf(material)!==undefined&&!k.restless&&still(k,object)){
          if(!first){
            all.call(three,object,material,scene,camera,lights,group,clipping,pass)
            return
          }
        }else if(same(k,object,material)){
          if(!first){if(short(k,object,camera))return}
          else if(fits(k,object,camera,lights)){
            lead(k,object)
            return
          }
        }
      }
    }
    all.call(three,object,material,scene,camera,lights,group,clipping,pass)
    if(!plain||k&&!k.own)return
    // A reflection may have been drawn in between.
    enter()
    keep(k,three._objects.get(object,material,scene,camera,lights,three._currentRenderContext,clipping,pass),object)
  }
  return own
}
