import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DataTexture,Scene,Texture,Vector3} from 'three'
import {createGround} from '../web/town/ground/shader.js'
import {flag,number} from '../web/render/gpu/nodes.js'
import {createSky} from '../web/render/weather.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {enamel} from '../web/vehicles/cars/enamel.js'
import {boxOf,fragmentOf} from './fixtures/shader-uniforms.mjs'

const at=<T,>(step:number,work:()=>T)=>{
  const before=levels.indexOf(initialLevel)
  startGraphics(step)
  try{return work()}finally{startGraphics(before)}
}

// The middle of a pixel can lie outside a thin triangle. The roughness there ran on below zero, and a seam shone like a mirror, in single white points.
test('a pixel at the edge of a seam takes the paint of a place on the car',()=>{
  const shader=at(5,()=>fragmentOf(boxOf(enamel('parked'),['sculptA','sculptB'])))
  const head=shader.split('fn main(')[1]
  for(const name of ['sculptCoat','sculptFinish','sculptKind','sculptShine'])
    assert.match(head,new RegExp(`@interpolate\\( ?perspective, centroid ?\\) ${name}\\b`),name)
})

// Each place around a lawn was paved or not, so the worn earth ended along the squares of the map.
test('worn earth in a lawn asks how much of a place is paved, on High and Ultra',()=>{
  const {u}=createSky(new Scene(),{toneMappingExposure:0,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},getRenderTarget:()=>null,setRenderTarget(){},render(){}})
  for(const step of [4,5])at(step,()=>{
    const ground=createGround({...u,autumn:number(0),late:number(0),rcHigh:flag(),rcRockTier:number(1)})
    const tile=ground.near(new DataTexture(),new Vector3(),{map:new Texture(),at:new Vector3()},new Texture(),false)
    assert.ok((fragmentOf(boxOf(tile)).match(/textureGather/g)?.length??0)>=12)
  })
})
