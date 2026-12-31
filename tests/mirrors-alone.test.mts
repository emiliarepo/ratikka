import test from 'node:test'
import assert from 'node:assert/strict'
import {MeshBasicNodeMaterial} from 'three/webgpu'
import {Fn,float,positionWorld,vec3,vec4} from 'three/tsl'
import {startGraphics} from '../web/render/levels.js'
import {boxOf,fragmentOf} from './fixtures/shader-uniforms.mjs'

startGraphics(5)
await import('../web/render/rainlight/index.js')
const [{glassMirror,groundMirrors,lacquerMirror,paintMirror},{around},{cityTree}]=await Promise.all([import('../web/render/rainlight/trace.js'),import('../web/render/rainlight/around.js'),import('../web/render/optics/rays.js')])
const away=vec3(0,.6,.8)
const shaderOf=(image:()=>ReturnType<typeof glassMirror>)=>{
  const material=new MeshBasicNodeMaterial()
  material.outputNode=Fn(()=>vec4(image(),1))()
  return fragmentOf(boxOf(material))
}

// When windows and cars walked the triangles of the city in the large pass that draws it, an NVIDIA card stopped within seconds and the page was lost.
test('nothing that mirrors the street walks the triangles of the city while the city is drawn',()=>{
  assert.match(shaderOf(()=>vec3(cityTree().strike(positionWorld,away,float(150),float(.5)).metres)),/var<storage/,'the test would not notice a walk')
  for(const [name,image] of Object.entries({glass:()=>glassMirror(positionWorld,away),lacquer:()=>lacquerMirror(positionWorld,away,float(.01)),paint:()=>paintMirror(positionWorld,away,float(.02)),
    ground:()=>groundMirrors(around)(positionWorld,away,float(.01))}))assert.doesNotMatch(shaderOf(image),/var<storage/,name)
})
