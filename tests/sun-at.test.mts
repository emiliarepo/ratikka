import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Scene,type Material,type Mesh} from 'three'
import {float,vec3} from 'three/tsl'
import {startGraphics} from '../web/render/levels.js'
import type {Over} from '../web/render/showers.js'
import {boxOf,vertexOf} from './fixtures/shader-uniforms.mjs'

// What streets are like is settled once, when the files load.
startGraphics(5)
const [{createWake},{createPuffs},{createPowder},{createCrumbs},{createSpray},{createGroove},{createSky}]=await Promise.all([import('../web/life/winter/wake.js'),import('../web/life/winter/puffs.js'),
  import('../web/life/answers/powder.js'),import('../web/life/answers/crumbs.js'),import('../web/render/rain/spray.js'),import('../web/life/answers/groove.js'),import('../web/render/weather.js')])
const sky=createSky(new Scene(),{toneMappingExposure:0,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},getRenderTarget:()=>null,setRenderTarget(){},render(){}})
const over={scene:new Scene(),veil:new Scene(),clear:()=>float(1),rest:()=>float(9),eyeAt:()=>vec3(0),normalAt:()=>vec3(0,1,0),picture:()=>vec3(0)} as unknown as Over

// Powder at the wheels of a bus in the shade of the houses once glowed orange like small flames, as it took the low sun for granted.
test('all that flies in the street of Ultra asks the map of the sun, once for each corner',()=>{
  const all:Record<string,Mesh>={wake:createWake(new Map(),{},sky).mesh,puffs:createPuffs().mesh,powder:createPowder(sky,over).mesh,spray:createSpray(sky,over).mesh}
  createCrumbs(sky,over)
  createGroove(sky,over,{})
  all.crumbs=over.scene.children[0] as Mesh
  all.groove=over.scene.children[1] as Mesh
  for(const [name,mesh] of Object.entries(all)){
    const shader=vertexOf(boxOf(mesh.material as Material,['born','motion','look']))
    assert.equal(shader.match(/texture_depth_2d;/g)?.length,1,name+' knows the map')
    assert.equal(shader.match(/textureLoad\(/g)?.length,1,name+' looks once')
  }
})
