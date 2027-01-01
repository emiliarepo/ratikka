import test from 'node:test'
import assert from 'node:assert/strict'
import {DirectionalLight,Group,HemisphereLight,Matrix4,Texture} from 'three'
import {texture} from 'three/tsl'
import {computeOf} from './fixtures/shader-uniforms.mjs'
import {startGraphics} from '../web/render/levels.js'

startGraphics(5)
const [{createBounce},{createCells},{cinemaUniforms},{createSpace},{opticsUniforms},{Lamplight},{Surroundings},{passPicture},{skyUniforms}]=await Promise.all([
  import('../web/render/optics/bounce.js'),import('../web/render/optics/cells.js'),import('../web/render/optics/cinema.js'),import('../web/render/optics/space.js'),import('../web/render/optics/steps.js'),
  import('../web/render/gpu/lamplight.js'),import('../web/render/gpu/surroundings.js'),import('../web/render/gpu/passes.js'),import('../web/render/weather.js')])

/** Lists that WebGPU grants to every shader. A card may have room for more, but nobody has to have it. */
const MOST=8

// With a second list of lamps the light that is traced by day had nine. The card refused it, and the streets lost that light.
test('the light that is traced on Ultra asks for no more lists than every graphics card has',()=>{
  type Given=Parameters<typeof createBounce>
  const display={surroundings:new Surroundings(),lamps:new Lamplight(),adopt(){},compute(){}} as unknown as Given[0]
  const sky={u:{...skyUniforms(),grains:{value:new Texture()}},sun:new DirectionalLight(),fill:new HemisphereLight(),own:{sun:1,fill:1}} as unknown as Given[1]
  const layers={buildings:new Group(),terrain:new Group(),bridges:new Group(),landmarks:new Group()},city={active:new Map(),changed:0,layers,palette:[]}
  const sun=texture(new Texture()),bounce=createBounce(display,sky,city as unknown as Given[2],{draw(){},complete:()=>true,due:()=>false} as unknown as Given[3],
    {sun,distantSun:sun,picture:sun,lit:sun,range:sun,distant:new Matrix4()} as unknown as Given[4])
  assert.ok(bounce)
  const cells=createCells(display,createSpace(passPicture().texture,passPicture().texture),opticsUniforms(),bounce,city,cinemaUniforms())
  for(const work of cells.work){
    const lists=computeOf(work).match(/var<storage[^;]*/g)??[]
    assert.ok(lists.length>0&&lists.length<=MOST,`${work.name}: ${lists.length} lists\n${lists.join('\n')}`)
  }
})
