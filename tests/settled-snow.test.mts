import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DataTexture,Scene,Texture,Vector3} from 'three'
import {startGraphics} from '../web/render/levels.js'
import {boxOf,fragmentOf,uniformsOf,vertexOf} from './fixtures/shader-uniforms.mjs'

// Whether streets are cleared is settled once, when the files load.
startGraphics(5)
const [{createGround},{capSnow},{lies},{flag,number},{createSky}]=await Promise.all([import('../web/town/ground/shader.js'),import('../web/life/winter/caps.js'),
  import('../web/render/stir/settled.js'),import('../web/render/gpu/nodes.js'),import('../web/render/weather.js')])
const {u}=createSky(new Scene(),{toneMappingExposure:0,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},getRenderTarget:()=>null,setRenderTarget(){},render(){}})

// A shader may read 16 pictures, and one more would leave the whole street out. So the powder comes from one that the ground reads anyway.
test('powder from passing trams lies on the ground and on benches, and the ground reads no more pictures than a card allows',()=>{
  const ground=createGround({...u,autumn:number(0),late:number(0),rcHigh:flag(),rcRockTier:number(1)})
  const tile=ground.near(new DataTexture(),new Vector3(),{map:new Texture(),at:new Vector3()},new Texture(),false)
  assert.ok(uniformsOf(tile).includes(lies))
  const pictures=fragmentOf(boxOf(tile)).match(/^.*: texture_.*$/gm)?.length??0
  assert.ok(pictures>0&&pictures<=16,'pictures: '+pictures)
  // The cap of a bench grows, and that of a tram roof does not.
  const sheets=(rides:boolean)=>vertexOf(boxOf(capSnow(rides),['cap'])).match(/^.*: texture_.*$/gm)?.length??0
  assert.equal(sheets(false),sheets(true)+1)
})
