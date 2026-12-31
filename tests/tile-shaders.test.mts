import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DataTexture,Scene,Texture,Vector3} from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {texture,vec3} from 'three/tsl'
import {createFacade} from '../web/town/buildings/facade.js'
import {joinery} from '../web/town/buildings/residential/joinery.js'
import {createGround,pastKerb} from '../web/town/ground/shader.js'
import {flag,number} from '../web/render/gpu/nodes.js'
import {createSky} from '../web/render/weather.js'
import {createHours} from '../web/render/shop-hours.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {develop} from '../web/render/film.js'
import {floraMaterial,floraUniforms} from '../web/town/flora/shader.js'
import {skinMap} from '../web/town/buildings/skin/map.js'
import {boxOf,fragmentOf,handedOn,uniformsOf} from './fixtures/shader-uniforms.mjs'
import {valueOf} from './tsl-value.mjs'

type V3=Node<'vec3'>
const {u}=createSky(new Scene(),{toneMappingExposure:0,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},getRenderTarget:()=>null,setRenderTarget(){},render(){}})

// Three takes two materials for one shader only if this key is the same. One node made for each tile is enough to part them.
test('all tiles of ground of a kind share a shader',()=>{
  const ground=createGround({...u,autumn:number(0),late:number(0),rcHigh:flag(),rcRockTier:number(1)})
  const tile=(edges:boolean,facets:boolean)=>ground.near(new DataTexture(),new Vector3(),{map:new Texture(),at:new Vector3()},edges?new Texture():null,facets).customProgramCacheKey()
  const kinds=[tile(false,false),tile(true,false),tile(false,true)]
  assert.equal(new Set(kinds).size,3)
  assert.deepEqual([tile(false,false),tile(true,false),tile(false,true)],kinds)
})

test('all tiles of houses share a shader',()=>{
  const facade=createFacade(u,u.grains.value)
  assert.equal(facade(new Texture()).customProgramCacheKey(),facade(new Texture()).customProgramCacheKey())
})

// The step is known only after all files are read. A constant at the head of a file would hold the step that most players start with.
test('only Ultra asks for the traced light in its walls, its ground and its leaves, and no step asks what film the hour has',()=>{
  const before=levels.indexOf(initialLevel)
  const asks=(step:number)=>{
    startGraphics(step)
    const grey=(colour:V3)=>Object.assign(new MeshBasicNodeMaterial(),{colorNode:colour}),film=uniformsOf(grey(develop(vec3(.2)))).length-uniformsOf(grey(vec3(.2))).length
    const ground=createGround({...u,autumn:number(0),late:number(0),rcHigh:flag(),rcRockTier:number(1)})
    const kinds={wall:createFacade(u,u.grains.value)(new Texture()),leaf:floraMaterial(texture(new Texture()),0,floraUniforms(u)),
      ground:ground.near(new DataTexture(),new Vector3(),{map:new Texture(),at:new Vector3()},null,false)}
    return [...Object.values(kinds).map(kind=>uniformsOf(kind).includes(u.traced)),film>0]
  }
  try{
    assert.deepEqual(asks(5),[true,true,true,false])
    assert.deepEqual(asks(4),[false,false,false,false])
  }finally{startGraphics(before)}
})

// A material may read 16 pictures. The sun map and the light of the street need some of them, so a wall may not take more than it does now.
test('only Ultra reads the skin of a wall, and its walls still have room for the light',()=>{
  const before=levels.indexOf(initialLevel)
  const reads=(step:number)=>{
    startGraphics(step)
    return new Set(uniformsOf(createFacade(u,u.grains.value,true,true)(new Texture()),'fragment').flatMap(node=>node&&'value' in node&&node.value instanceof Texture?[node.value]:[]))
  }
  try{
    const ultra=reads(5)
    assert.ok(ultra.has(skinMap.value)&&ultra.size<=10,`${ultra.size} pictures`)
    assert.ok(!reads(4).has(skinMap.value))
  }finally{startGraphics(before)}
})

// At night the sun is below the ground, so its shade behind a kerb covers half a metre of the street. It once took the light of the lamps as well.
test('a kerb keeps the sun off the street beside it, and never a lamp',()=>{
  const before=levels.indexOf(initialLevel)
  startGraphics(5)
  try{
    const ground=createGround({...u,autumn:number(0),late:number(0),rcHigh:flag(),rcRockTier:number(1)})
    const tile=ground.near(new DataTexture(),new Vector3(),{map:new Texture(),at:new Vector3()},new Texture(),false) as unknown as MeshBasicNodeMaterial&{receivedShadowNode:(shadow:V3)=>V3}
    assert.deepEqual(valueOf(pastKerb(vec3(1)),{groundShaded:.75}),[.25,.25,.25])
    assert.equal(typeof tile.receivedShadowNode,'function')
    assert.ok(!fragmentOf(boxOf(tile)).includes('groundShaded'),'nothing but the shadow of the sun reads it')
  }finally{startGraphics(before)}
})

// For exp2(2) a graphics card gave a hair more than 4. A mark numbered above 255 was then read as another one, and lids were missing.
test('the ground unpacks whole numbers without a power of two that only comes close',()=>{
  const before=levels.indexOf(initialLevel)
  startGraphics(5)
  try{
    const ground=createGround({...u,autumn:number(0),late:number(0),rcHigh:flag(),rcRockTier:number(1)}),tile=ground.near(new DataTexture(),new Vector3(),{map:new Texture(),at:new Vector3()},new Texture(),false)
    assert.doesNotMatch(fragmentOf(boxOf(tile)),/floor\([^\n]*exp2\(/)
  }finally{startGraphics(before)}
})

// A graphics card takes no more than 16 and then draws nothing at all, without a word to the player.
test('the windows, shops, walls and ground of Ultra hand on no more than 16 values to a pixel',()=>{
  const before=levels.indexOf(initialLevel)
  startGraphics(5)
  try{
    const window=joinery(u,u.grains.value,vec3(0),['plaster','wood','putty','sheet','white','cloth','leaf','pot','iron','glow','bulb','outer','inner','granite'],number(1))
    const shop=joinery(u,u.grains.value,vec3(0),['wood','white','linen','canvas','iron','bulb','boards','tiles','goods','outer','inner','granite'],number(1),createHours())
    const ground=createGround({...u,autumn:number(0),late:number(0),rcHigh:flag(),rcRockTier:number(1)})
    const kinds={...window,...Object.fromEntries(Object.entries(shop).map(([name,kind])=>['shop '+name,kind])),wall:createFacade(u,u.grains.value,true,true)(new Texture()),
      ground:ground.near(new DataTexture(),new Vector3(),{map:new Texture(),at:new Vector3()},new Texture(),false)}
    for(const [name,kind] of Object.entries(kinds)){
      const inputs=handedOn(boxOf(kind,['made','grow','bay','coat','trim','fieldInfo','houseInfo','plot']))
      assert.ok(inputs>0&&inputs<=16,`${name}: ${inputs}`)
    }
  }finally{startGraphics(before)}
})
