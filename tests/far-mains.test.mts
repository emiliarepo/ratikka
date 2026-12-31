import assert from 'node:assert/strict'
import {test} from 'node:test'
import {DataTexture,type Material} from 'three'
import {startGraphics} from '../web/render/levels.js'
import {createSkyUniforms} from './far-sky.mjs'
import {uniformsOf} from './fixtures/shader-uniforms.mjs'

startGraphics(5)
const {mains}=await import('../web/render/mains.js'),{FarHouses}=await import('../web/town/far/houses.js'),{shoreLight}=await import('../web/town/far/shore.js'),{FarLand}=await import('../web/town/far/ground.js')
const asks=(material:Material)=>uniformsOf(material as Parameters<typeof uniformsOf>[0]).includes(mains.on as never)
test('the lights of the far city hang on the mains as well',()=>{
  const u=createSkyUniforms(),picture=new DataTexture(new Uint8Array(16),2,2),houses=new FarHouses(u,picture,[0,0,8,8]) as unknown as {wall:Material}
  assert.ok(asks(houses.wall),'windows')
  assert.ok(asks(shoreLight([[0,0]],()=>true,u).mesh.material),'lights on the water')
  const land=new FarLand(picture,{hills:new Uint8Array(128),step:12,columns:8,rows:8,bounds:[0,0,96,96]} as never,u as never) as unknown as {mesh:{material:Material}}
  assert.ok(asks(land.mesh.material),'streets')
})
