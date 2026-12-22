import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group,PerspectiveCamera,Scene} from 'three'
import {createSky,type SkyRenderer} from '../web/render/weather.js'
import {field,smooth,extract,composite} from '../web/render/optics/shaders.js'

test('sky.reflect hides excluded layers during mirror render and restores visibility',()=>{
  const scene=new Scene()
  const shown=new Group(),alreadyHidden=new Group(),kept=new Group()
  shown.visible=true
  alreadyHidden.visible=false
  kept.visible=true
  scene.add(shown,alreadyHidden,kept)

  let observed:{shown:boolean;alreadyHidden:boolean;kept:boolean}|null=null
  const renderer:SkyRenderer={
    toneMappingExposure:1,
    shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},
    getRenderTarget:()=>null,
    setRenderTarget(){},
    render(){
      observed={shown:shown.visible,alreadyHidden:alreadyHidden.visible,kept:kept.visible}
    }
  }
  const sky=createSky(scene,renderer)
  const camera=new PerspectiveCamera(54,16/9,0.2,4000)
  camera.position.set(1000,12,0)
  sky.reflect(camera,true,true,[shown,alreadyHidden])

  assert.deepEqual(observed,{shown:false,alreadyHidden:false,kept:true})
  assert.equal(shown.visible,true)
  assert.equal(alreadyHidden.visible,false)
  assert.equal(kept.visible,true)
})

test('sky.reflect restores visibility even if mirror render throws',()=>{
  const scene=new Scene()
  const shown=new Group()
  shown.visible=true
  scene.add(shown)

  const renderer:SkyRenderer={
    toneMappingExposure:1,
    shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},
    getRenderTarget:()=>null,
    setRenderTarget(){},
    render(){throw new Error('boom')}
  }
  const sky=createSky(scene,renderer)
  const camera=new PerspectiveCamera(54,16/9,0.2,4000)
  camera.position.set(1000,12,0)
  assert.throws(()=>sky.reflect(camera,true,true,[shown]),/boom/)
  assert.equal(shown.visible,true)
})

test('optics smooth and composite skip distant/sky 3x3 taps when shafts are inactive',()=>{
  assert.match(smooth,/center\.z>106\.\s*&&\s*center\.y<\.0005/)
  assert.match(composite,/z<=112\.\s*\|\|\s*scattering>\.001/)
  assert.match(composite,/aerial/)
  assert.match(field,/vec3 q=p\+sunEye\*d/)
  assert.match(extract,/hasSpill>\.5/)
  assert.match(composite,/hasSpill>\.5/)
})

test('buildings glazing shader applies screen-space specular anti-aliasing',async()=>{
  const {readFileSync}=await import('node:fs')
  const src=readFileSync(new URL('../src/town/buildings/index.ts',import.meta.url),'utf8')
  assert.match(src,/float specAA=1\.-smoothstep/)
  assert.match(src,/float specExp=mix\(18\.,56\.,specAA\)/)
  const terrain=readFileSync(new URL('../src/town/ground/terrain.ts',import.meta.url),'utf8')
  assert.match(terrain,/vec2 rcRipple\(vec2 p,float time\)/)
})
