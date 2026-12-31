import test from 'node:test'
import assert from 'node:assert/strict'
import {Color,DataTexture,Mesh,PerspectiveCamera,Scene,Vector3,type Material} from 'three'
import {bePage,createCard} from './fixtures/gpu-card.mjs'

bePage()
const {createDisplay}=await import('../web/render/gpu/display.js'),{createSplashes}=await import('../web/render/rain/splashes.js')
const {MOST_BODIES}=await import('../web/render/dry.js'),{float,uniform,vec3}=await import('three/tsl')

test('every drawing of rain on the ground asks for the insides of the vehicles',async()=>{
  const card=createCard(),drawings:string[]=[]
  card.plug()
  const display=await createDisplay(card.canvas),{device}=(display as unknown as {backend:{device:{createShaderModule(plan:{code:string}):object}}}).backend,make=device.createShaderModule
  device.createShaderModule=plan=>{drawings.push(plan.code);return make(plan)}
  display.setSize(320,180,false)
  const scene=new Scene(),colour=()=>uniform(new Color(1,1,1)),grains=new DataTexture(new Uint8Array(4),1,1)
  const u={grains:{value:grains},skyMid:colour(),horizon:colour()} as unknown as Parameters<typeof createSplashes>[0]['u']
  const splashes=createSplashes({u},{scene,veil:new Scene(),clear:()=>float(1),rest:()=>float(1),eyeAt:uv=>vec3(uv,-5),normalAt:()=>vec3(0,1,0),picture:uv=>vec3(uv,0)})
  splashes.update(1,1,0,new Vector3(),0,[],[])
  const names=scene.children.filter((o):o is Mesh=>o instanceof Mesh&&o.visible).map(o=>(o.material as Material).name)
  assert.equal(names.length,3,names.join())
  for(const drawing of scene.children){
    for(const other of scene.children)other.visible=other===drawing
    drawings.length=0
    display.render(scene,new PerspectiveCamera())
    const rooms=drawings.filter(code=>code.includes(`vec4<f32>, ${MOST_BODIES} >`)).length
    assert.ok(rooms>0,((drawing as Mesh).material as Material).name+' falls through the roofs of trams')
    // Between a roof and the street behind it the metres jump, and a slope across that jump looks like level ground: every edge of a car had pale dots.
    assert.ok(!drawings.some(code=>/dpd[xy]/.test(code)),((drawing as Mesh).material as Material).name+' asks normalAt which way the ground faces')
  }
  splashes.dispose()
})
