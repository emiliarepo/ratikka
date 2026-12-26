import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DataTexture,Scene,Texture,Vector3} from 'three'
import {createFacade} from '../web/town/buildings/facade.js'
import {createGround} from '../web/town/ground/shader.js'
import {flag,number} from '../web/render/gpu/nodes.js'
import {createSky} from '../web/render/weather.js'

const {u}=createSky(new Scene(),{toneMappingExposure:0,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},getRenderTarget:()=>null,setRenderTarget(){},render(){}})

// Three takes two materials for one shader only if this key is the same. One node made for each tile is enough to part them.
test('all tiles of ground of a kind share a shader',()=>{
  const ground=createGround({...u,autumn:number(0),rcHigh:flag(),rcRockTier:number(1)})
  const tile=(edges:boolean,facets:boolean)=>ground.near(new DataTexture(),new Vector3(),{map:new Texture(),at:new Vector3()},edges?new Texture():null,facets).customProgramCacheKey()
  const kinds=[tile(false,false),tile(true,false),tile(false,true)]
  assert.equal(new Set(kinds).size,3)
  assert.deepEqual([tile(false,false),tile(true,false),tile(false,true)],kinds)
})

test('all tiles of houses share a shader',()=>{
  const facade=createFacade(u,u.grains.value)
  assert.equal(facade(new Texture()).customProgramCacheKey(),facade(new Texture()).customProgramCacheKey())
})
