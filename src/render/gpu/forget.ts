import type {BufferGeometry,Material,Object3D} from 'three'

/** Three's record of one drawn shape, as far as letting go of it needs. */
interface Kept {
  object:Object3D;geometry:BufferGeometry;material:Material;_sourceMaterial:Material|null;_bindings:object[]|null
  initialCacheKey:number;onGeometryDispose:()=>void;onObjectDispose:()=>void;onDispose:(()=>void)|null;dispose():void
}
interface Counted {usedTimes:number}
interface Pipeline extends Counted {vertexProgram:Counted;fragmentProgram:Counted}
export interface Records {
  _objects:{createRenderObject(...args:unknown[]):Kept}
  _bindings:{get(of:object):{initialized?:boolean};getForRender(of:object):object[]}
  _pipelines:{getForRender(of:object,links?:unknown):Pipeline|undefined;get(of:object):{pipeline?:Pipeline};delete(of:object):void}
  _nodes:{get(of:object):{nodeBuilderState?:Counted};delete(of:object):void;nodeBuilderCache:Map<number,Counted>}
  _geometries:{has(of:object):boolean;get(of:object):{onDispose?:()=>void}}
}

// A tile's window table or a street fade's blend weight belongs to one material.
// Their shaders can live with the shared paint, which outlasts all its copies.
const originals=new WeakMap<Material,Material>()
export function shareShaders(copy:Material,paint:Material){
  originals.set(copy,originals.get(paint)??paint)
}

/** Three keeps a record of every shape it has drawn, with all its arrays, until its
 * material goes. Ours are shared by the whole city, so each tile ever visited would
 * stay in memory. Let go of the record with the shape. `gone` hears of every
 * record that ends, before its buffers do.
 * The result takes a shape off the graphics card that goes on to live. */
export function forgetWithShape({_objects,_bindings,_pipelines,_nodes,_geometries}:Records,gone:(record:object)=>void){
  const {createRenderObject}=_objects,bind=_bindings.getForRender,build=_pipelines.getForRender,saved=new WeakMap<Material,Set<object>>(),left=new WeakSet<object>(),ours=new WeakSet<()=>void>()
  // A shape can go while it is made ready. Three would go on with it, and ask for pictures that are gone too.
  _bindings.getForRender=record=>left.has(record)?[]:bind.call(_bindings,record)
  _pipelines.getForRender=(record,links)=>left.has(record)?undefined:build.call(_pipelines,record,links)
  /** The last shape of a kind would take its shader along, and the next tile would
   * wait for a new one. Count the material as a user of it instead. */
  function keepShader(record:Kept,material=record._sourceMaterial??record.material){
    const {pipeline}=_pipelines.get(record),{nodeBuilderState}=_nodes.get(record)
    if(!pipeline||!nodeBuilderState)return
    let own=saved.get(material)
    if(!own)saved.set(material,own=new Set())
    // Two kinds of shape can come to the same shader, each with a text of its own that takes as long to write again.
    // A text that Three writes for one object only is of no use to the next.
    const again=!own.has(nodeBuilderState)&&_nodes.nodeBuilderCache.get(record.initialCacheKey)===nodeBuilderState
    if(own.has(pipeline)&&!again)return
    own.add(pipeline)
    own.add(nodeBuilderState)
    const user={isRenderObject:true,initialCacheKey:record.initialCacheKey}
    _pipelines.get(user).pipeline=pipeline
    _nodes.get(user).nodeBuilderState=nodeBuilderState
    for(const used of [pipeline,pipeline.vertexProgram,pipeline.fragmentProgram,nodeBuilderState])used.usedTimes++
    const release=()=>{
      material.removeEventListener('dispose',release)
      saved.delete(material)
      _pipelines.delete(user)
      _nodes.delete(user)
    }
    material.addEventListener('dispose',release)
  }
  _objects.createRenderObject=(...args)=>{
    const record=createRenderObject.apply(_objects,args)
    // Three moves the first listener along when a shape gets another geometry.
    // Repeated shapes let go of their places before their geometry, and tell only the second.
    record.geometry.removeEventListener('dispose',record.onGeometryDispose)
    record.object.removeEventListener('dispose',record.onObjectDispose)
    record.onGeometryDispose=record.onObjectDispose=()=>{
      if(!originals.has(record._sourceMaterial??record.material))keepShader(record)
      // A shape that was made ready and never drawn is no user of its bindings yet. Three would
      // count it off all the same, and destroy the lights and the camera that others still use.
      if(!_bindings.get(record).initialized)record._bindings=[]
      record.dispose()
    }
    ours.add(record.onGeometryDispose)
    record.geometry.addEventListener('dispose',record.onGeometryDispose)
    record.object.addEventListener('dispose',record.onObjectDispose)
    const {onDispose}=record
    // Three also ends a record when it needs another one for the same shape.
    record.onDispose=()=>{
      // Both a change of paint on a live mesh and disposal can end its record.
      const original=originals.get(record._sourceMaterial??record.material)
      if(original)keepShader(record,original)
      gone(record)
      onDispose?.call(record)
      left.add(record)
    }
    return record
  }
  return (shape:BufferGeometry|Object3D)=>{
    // Its `dispose` would also tell the city, which then drops pictures and materials.
    const {_listeners}=shape as {_listeners?:{dispose?:(()=>void)[]}}
    for(const listener of [..._listeners?.dispose??[]])if(ours.has(listener))listener()
    if(_geometries.has(shape))_geometries.get(shape).onDispose?.()
  }
}
