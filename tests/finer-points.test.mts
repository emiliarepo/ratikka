import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBasicNodeMaterial,type TextureNode} from 'three/webgpu'
import {dFdx,dFdy,fwidth,texture,uv,vec3,vec4} from 'three/tsl'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {startGraphics,ultraShare} from '../web/render/levels.js'

bePage()
startGraphics(5)
const {createDisplay}=await import('../web/render/gpu/display.js'),{Pass,passPicture}=await import('../web/render/gpu/passes.js')

test('Ultra draws fewer points than the screen has, and still reads stone and joints as finely as the screen asks for',async()=>{
  const card=createCard(),programs:string[]=[]
  card.plug()
  const display=await createDisplay(card.canvas),device=(display as unknown as {backend:{device:{createShaderModule(plan:{code:string}):object}}}).backend.device
  const make=device.createShaderModule
  device.createShaderModule=plan=>{programs.push(plan.code);return make(plan)}
  display.setSize(320,180,false)
  const stone=new T.DataTexture(new Uint8Array(4),1,1),material=new MeshBasicNodeMaterial(),scene=new T.Scene()
  Object.assign(stone,{minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true,needsUpdate:true})
  const scan=(texture(stone).sample(uv().mul(3)) as unknown as TextureNode).grad(dFdx(uv()),dFdy(uv()))
  material.colorNode=vec3(fwidth(uv().x)).add(scan.rgb).add(texture(stone,uv()).rgb)
  const camera=new T.PerspectiveCamera()
  camera.position.z=2
  scene.add(new T.Mesh(new T.PlaneGeometry(),material))
  display.render(scene,camera)
  const code=programs.find(c=>c.includes('textureSampleGrad'))
  assert.ok(code,'the scan names its own footprint')
  const share=String(ultraShare).replace('.','\\.')
  for(const [name,call] of [['dFdx_on_screen_vec2','dpdx'],['dFdy_on_screen_vec2','-dpdy'],['fwidth_on_screen_float','fwidth']]){
    assert.match(code,RegExp(`fn ${name}\\( v : \\S+ \\) -> \\S+ \\{ return ${call}\\( v \\) \\* ${share}; \\}`))
    assert.equal(code.split(`fn ${name}(`).length,2)
  }
  assert.doesNotMatch(code.replace(/fn \w+_on_screen.*/g,''),/dpdx|dpdy|fwidth\(/)
  assert.match(code,/textureSampleGrad\([^;]*dFdx_on_screen_vec2\([^;]*\) \* 0\.707, \( dFdy_on_screen_vec2/)
  assert.match(code,/textureSampleBias\([^;]*-0\.915/)
  // The drops on the windscreen are painted on the finished picture, which has all points.
  programs.length=0
  new Pass('Drops',vec4(fwidth(uv().x))).draw(display,passPicture())
  assert.ok(programs.some(c=>/fwidth\(/.test(c)&&!c.includes('_on_screen')))
})
