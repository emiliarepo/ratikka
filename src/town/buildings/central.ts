import {complete,type Work} from '../../core/works.js'
import {Group, Mesh, type Frustum} from 'three'
import {SIZE, type Ground} from '../ground/spatial.js'
import type {AtPlatform} from '../../vehicles/long-distance/spec.js'
import {packSurface} from '../../render/packed.js'

type Point={x:number,z:number}
type Eye=Point & {y:number}
interface Running {key:string,s:number,doors?:number}
type Frame={night:number,hour:number,clock:number,walker?:Point|null,trains?:readonly Running[],own?:Running|null,far?:readonly AtPlatform[],
  covered?(x:number,y:number,z:number):boolean}
interface Model {
  group:Group
  update(ctx:Frame):void
  dispose():void
}
interface Platforms extends NonNullable<Ground['terminus']> {
  travellers?:Group
  /** Suitcases that roll now. */
  rolling?:readonly {id:number;x:number;y:number;z:number;speed:number}[]
  stock:readonly {pad:{track:number},sm5:{group:Group}}[]
  models:readonly Model[]
  update(ctx:Frame,p:Eye,ahead?:Eye,frustum?:Frustum):void
  dispose():void
}

// Build ahead of the visible edge. Keep one cell on departure so reversing
// near the edge won't repeatedly rebuild atlases. Desktop keeps eager warmup.
function nearby<M extends {dispose():void}>(mobile:boolean,radius:number,build:()=>Work<M>){
  let model:M|undefined,pending:Work<M>|undefined
  function get(){
    if(!model){
      model=complete(pending??build())
      pending=undefined
    }
    return model
  }
  function dispose(){
    // Partial meshes are still private to the builder and have never reached the GPU.
    pending=undefined
    model?.dispose()
    model=undefined
  }
  /** Says whether all that belongs at this distance stands. */
  function select(distance:number,mode:'prepare'|'approach'|'underground'='prepare'){
    if(mobile&&distance>radius+SIZE)dispose()
    if(model||distance>=radius+SIZE/4)return true
    if(mode==='prepare'||mode==='approach'&&distance<radius){get();return true}
    // At 8× the 48 m approach took 31 frames for roughly 125 ms of work.
    const end=performance.now()+4
    pending??=build()
    do{
      const step=pending.next()
      if(step.done){model=step.value;pending=undefined;return true}
    }while(performance.now()<end)
    return false
  }
  if(!mobile)get()
  return {get,select,dispose,get current(){return model}}
}

export const withinYard=(x:number,z:number)=>z<=-144&&z>=-613&&x>=-392&&x<=-192
export const withinTerminal=(x:number,z:number)=>x>=-393&&x<=-268&&z>=-335&&z<=-118

export function centralStation(mobile:boolean,build:()=>Work<{models:Model[],platforms(parent:Group):Work<Platforms>}>){
  const group=new Group()
  group.name='Rautatientori ja Elielinaukio'
  const facades=nearby(mobile,2260,function*(){
    const {models,platforms}=yield* build()
    if(mobile)for(const item of models){
      const meshes:Mesh[]=[]
      item.group.traverse(o=>{if(o instanceof Mesh)meshes.push(o)})
      for(const mesh of meshes){
        yield
        packSurface(mesh.geometry)
      }
    }
    for(const item of models)group.add(item.group)
    return {models,platforms,dispose(){
      for(const item of models){
        item.group.removeFromParent()
        item.dispose()
      }
    }}
  })
  const detail=nearby(mobile,1250,function*(){return yield* facades.get().platforms(group)})
  function prepare(p:Point,approaching=false){
    const distance=Math.hypot(p.x+270,p.z+226)
    detail.select(distance)
    facades.select(distance,approaching?'approach':'prepare')
    return distance
  }
  // A sealed tunnel cannot see the station, even inside its normal draw radius.
  // Keep the facade builder moving between the less frequent street updates. Says whether it is done.
  function underground(p:Point){
    const distance=Math.hypot(p.x+270,p.z+226),shell=facades.select(distance,'underground')
    group.visible=false
    return (!facades.current&&distance<=1250+SIZE||detail.select(distance,'underground'))&&shell
  }
  function update(ctx:Frame,p:Eye,ahead?:Eye,frustum?:Frustum){
    group.visible=prepare(p,true)<2260
    if(!group.visible)return
    for(const item of facades.get().models)item.update(ctx)
    detail.current?.update(ctx,p,ahead,frustum)
  }
  // Ground.spawn can run before the first frame of a jump, and remote map
  // probes need the exact same supports and wing walls as a local walker.
  function surface(x:number,z:number,y:number){
    if(!withinYard(x,z))return null
    return detail.get().surface(x,z,y)
  }
  function blocks(x:number,z:number){
    if(!withinTerminal(x,z))return false
    return detail.get().blocks(x,z)
  }
  function dispose(){
    detail.dispose()
    facades.dispose()
    group.clear()
  }
  return {group,prepare,underground,update,surface,blocks,dispose,
    get models(){return [...(facades.current?.models??[]),...(detail.current?.models??[])]},
    get travellers(){return detail.current?.travellers},
    get rolling(){return detail.current?.rolling},
    get stock(){return detail.current?.stock??[]}}
}

export function campus(mobile:boolean,build:()=>Model){
  const group=new Group()
  group.name='Vuorikatu 12 · Helsingin yliopisto'
  const detail=nearby(mobile,1650,function*(){
    const model=build()
    if(mobile)model.group.traverse(o=>{if(o instanceof Mesh)packSurface(o.geometry)})
    group.add(model.group)
    return {update:(ctx:Frame)=>model.update(ctx),dispose(){
      model.group.removeFromParent()
      model.dispose()
    }}
  })
  function prepare(p:Point){
    const distance=Math.hypot(p.x-87,p.z+160)
    detail.select(distance)
    return distance
  }
  function update(ctx:Frame,p:Point){
    group.visible=prepare(p)<1650
    if(group.visible)detail.get().update(ctx)
  }
  return {group,prepare,update,dispose:detail.dispose}
}
