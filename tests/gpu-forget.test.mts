import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,InstancedMesh,MeshBasicMaterial,Object3D,type BufferGeometry,type Material} from 'three'
import {forgetWithShape,shareShaders,type Records} from '../web/render/gpu/forget.js'

/** Three's books, as far as they count who still uses a shader. */
function setup(){
  const own=()=>{
    const kept=new WeakMap<object,Record<string,unknown>>()
    return {get(of:object){let o=kept.get(of);if(!o)kept.set(of,o={});return o},delete(of:object){kept.delete(of)}}
  }
  const pipelines=own(),nodes=own(),bindings=own(),shared={usedTimes:0},alive=new Set<object>(),gone:object[]=[]
  const shader={usedTimes:0,vertexProgram:{usedTimes:0},fragmentProgram:{usedTimes:0}},state={usedTimes:0}
  const release=(of:object)=>{
    if(pipelines.get(of).pipeline)for(const used of [shader,shader.vertexProgram,shader.fragmentProgram])used.usedTimes--
    pipelines.delete(of)
  }
  const objects={createRenderObject(geometry:BufferGeometry,material:Material,drawn:boolean,ready=drawn,object=new Object3D(),text=state,initialCacheKey=1){
    const record={object,geometry,material,_sourceMaterial:null,_bindings:null as {usedTimes:number}[]|null,initialCacheKey,onGeometryDispose(){},onObjectDispose(){},onDispose(){},
      dispose(){
        record.onDispose()
        alive.delete(record)
        for(const group of record._bindings??[shared])group.usedTimes--
        release(record);books._nodes.delete(record)}}
    alive.add(record)
    if(drawn){
      bindings.get(record).initialized=true
      shared.usedTimes++
    }
    if(ready){
      pipelines.get(record).pipeline=shader
      nodes.get(record).nodeBuilderState=text
      for(const used of [shader,shader.vertexProgram,shader.fragmentProgram,text])used.usedTimes++
    }
    return record
  }}
  const held=new Map<object,{onDispose():void}>()
  const books={_geometries:{has:(of:object)=>held.has(of),get:(of:object)=>held.get(of)},_objects:objects,_bindings:{get:bindings.get,getForRender:(_:object):object[]=>[shared]},_pipelines:{get:pipelines.get,getForRender:(_:object):object|undefined=>shader,delete:release},
    _nodes:{get:nodes.get,nodeBuilderCache:new Map([[1,state]]),delete(of:object){const {nodeBuilderState:text}=nodes.get(of) as {nodeBuilderState?:{usedTimes:number}};if(text)text.usedTimes--;nodes.delete(of)}}}
  const letGo=forgetWithShape(books as unknown as Records,record=>gone.push(record))
  return {letGo,held,books,objects,alive,gone,shader,state,shared}
}

test('a tile that goes takes its record along, and leaves its shader for the next tile',()=>{
  const {objects,alive,gone,shader,state}=setup(),material=new MeshBasicMaterial()
  for(let tile=0;tile<20;tile++){
    const geometry=new BoxGeometry()
    objects.createRenderObject(geometry,material,true)
    geometry.dispose()
  }
  assert.equal(alive.size,0)
  assert.equal(gone.length,20)
  assert.equal(shader.usedTimes,1)
  material.dispose()
  assert.equal(shader.usedTimes,0)
  assert.equal(state.usedTimes,0)
})

test('two kinds of shape with one shader both leave their text, and a text for one object goes with it',()=>{
  const {books,objects,shader,state}=setup(),material=new MeshBasicMaterial(),other={usedTimes:0}
  books._nodes.nodeBuilderCache.set(2,other)
  for(const [text,key] of [[state,1],[other,2],[state,1],[other,2]] as const)
    objects.createRenderObject(new BoxGeometry(),material,true,true,undefined,text,key).geometry.dispose()
  assert.deepEqual([state.usedTimes,other.usedTimes,shader.usedTimes],[1,1,2])
  const once={usedTimes:0}
  objects.createRenderObject(new BoxGeometry(),material,true,true,undefined,once,3).geometry.dispose()
  assert.equal(once.usedTimes,0)
  material.dispose()
  assert.deepEqual([state.usedTimes,other.usedTimes,shader.usedTimes],[0,0,0])
})

test('street fades keep one shader until the original paint goes',()=>{
  const {objects,alive,shader,state}=setup(),base=new MeshBasicMaterial()
  for(let tile=0;tile<20;tile++){
    const copy=base.clone()
    const sheet=base.clone()
    shareShaders(sheet,base)
    shareShaders(copy,sheet)
    const record=objects.createRenderObject(new BoxGeometry(),copy,true)
    copy.addEventListener('dispose',()=>record.dispose())
    if(tile%2)copy.dispose()
    else record.geometry.dispose()
    sheet.dispose()
    assert.equal(alive.size,0)
    assert.equal(shader.usedTimes,1)
    assert.equal(state.usedTimes,1)
  }
  base.dispose()
  assert.equal(shader.usedTimes,0)
  assert.equal(state.usedTimes,0)
})

test('a record that Three replaces is reported while its shape lives on',()=>{
  const {objects,gone}=setup(),geometry=new BoxGeometry(),material=new MeshBasicMaterial()
  const old=objects.createRenderObject(geometry,material,true)
  old.dispose()
  assert.deepEqual(gone,[old])
})

test('repeated shapes leave their shader too, and are let go of once',()=>{
  const {objects,alive,gone,shader}=setup(),material=new MeshBasicMaterial(),geometry=new BoxGeometry(),balconies=new InstancedMesh(geometry,material,2)
  const record=objects.createRenderObject(geometry,material,true,true,balconies),{dispose}=record
  // Three takes its listeners off here.
  record.dispose=()=>{
    balconies.removeEventListener('dispose',record.onObjectDispose)
    geometry.removeEventListener('dispose',record.onGeometryDispose)
    dispose()
  }
  balconies.dispose()
  geometry.dispose()
  assert.equal(alive.size,0)
  assert.equal(gone.length,1)
  assert.equal(shader.usedTimes,1)
})

test('a shape that was never drawn goes without a shader',()=>{
  const {objects,alive,shader}=setup(),geometry=new BoxGeometry()
  objects.createRenderObject(geometry,new MeshBasicMaterial(),false)
  geometry.dispose()
  assert.equal(alive.size,0)
  assert.equal(shader.usedTimes,0)
})

test('a shape that was only made ready leaves the lights and the camera to the others',()=>{
  const {objects,shared}=setup(),material=new MeshBasicMaterial(),waiting=new BoxGeometry()
  objects.createRenderObject(new BoxGeometry(),material,true)
  objects.createRenderObject(waiting,material,false,true)
  waiting.dispose()
  assert.equal(shared.usedTimes,1)
})

test('a shape that goes while it is made ready is left alone from then on',()=>{
  const {books,objects,shared}=setup(),geometry=new BoxGeometry()
  const going=objects.createRenderObject(geometry,new MeshBasicMaterial(),false,true),staying=objects.createRenderObject(new BoxGeometry(),new MeshBasicMaterial(),true)
  geometry.dispose()
  assert.deepEqual(books._bindings.getForRender(going),[])
  assert.equal(books._pipelines.getForRender(going),undefined)
  assert.deepEqual(books._bindings.getForRender(staying),[shared])
})

test('a shape is taken off the card without a word to the city, and keeps its shader',()=>{
  const {objects,letGo,held,alive,shader}=setup(),geometry=new BoxGeometry(),told:string[]=[]
  geometry.addEventListener('dispose',()=>told.push('city'))
  held.set(geometry,{onDispose(){told.push('card');held.delete(geometry)}})
  objects.createRenderObject(geometry,new MeshBasicMaterial(),true)
  letGo(geometry)
  assert.equal(alive.size,0)
  assert.equal(shader.usedTimes,1)
  assert.deepEqual(told,['card'])
})
