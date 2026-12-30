import type {Camera,RenderTarget} from 'three'

/** Three's record of one draw. The first of these lets go of it and leaves its shader for the next. */
interface Kept {onGeometryDispose():void}
/** The parts of Three's renderer that keep records. */
export interface Keeping {
  _renderContexts:{get(target:RenderTarget|null,mrt?:object|null,depth?:number,camera?:Camera|null):object}
  _objects:{createRenderObject(...args:unknown[]):Kept}
}
interface Picture {number:number;records:WeakRef<Kept>[];thrown:boolean;/** Frames since it was thrown away. */age:number}
/** A new size also throws a picture away, but it is drawn again at once. */
const LATER=120
/** Records to let go of in a frame. */
const FEW=40

/** Three keeps one record of a draw for all pictures of one kind, such as the street and what mirrors see of it. Each picture
 * then undoes what the one before found out, every shape in both is prepared anew each time, and none is ever recorded.
 * This gives each scene picture records of its own. The shaders stay shared. Call `step` once a frame: a picture that was
 * thrown away and is not drawn again lets go of its records. */
export function ownRecords({_renderContexts:contexts,_objects:objects}:Keeping){
  const {get}=contexts,{createRenderObject}=objects,pictures=new WeakMap<RenderTarget,Picture>(),owners=new WeakMap<object,Picture>(),thrown=new Set<Picture>()
  let last=0
  contexts.get=(target=null,mrt=null,depth=0,camera=null)=>{
    // Four samples mark a picture of a scene.
    if(!target?.samples)return get.call(contexts,target,mrt,depth,camera)
    let own=pictures.get(target)
    if(!own){
      const made:Picture=own={number:++last,records:[],thrown:false,age:0}
      pictures.set(target,made)
      target.addEventListener('dispose',()=>{
        made.thrown=true
        made.age=0
        thrown.add(made)
      })
    }
    own.thrown=false
    // Three tells contexts of one kind apart by the depth of the call, which never comes near a thousand.
    const context=get.call(contexts,target,mrt,depth+own.number*1000,camera)
    owners.set(context,own)
    return context
  }
  objects.createRenderObject=(...args)=>{
    const record=createRenderObject.apply(objects,args),own=args.map(arg=>typeof arg==='object'&&arg?owners.get(arg):undefined).find(Boolean)
    if(own){
      // What went with its shape needs no place in the list.
      if(own.records.length%512===511)own.records=own.records.filter(kept=>kept.deref())
      own.records.push(new WeakRef(record))
    }
    return record
  }
  return {step(){
    for(const picture of thrown){
      if(!picture.thrown){thrown.delete(picture);continue}
      if(++picture.age<LATER)continue
      for(const kept of picture.records.splice(-FEW))kept.deref()?.onGeometryDispose()
      if(!picture.records.length)thrown.delete(picture)
    }
  }}
}
