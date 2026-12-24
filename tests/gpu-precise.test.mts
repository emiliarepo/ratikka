import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {bePage,createCard} from './fixtures/gpu-card.mjs'

bePage()
const {createDisplay}=await import('../web/render/gpu/display.js'),{rest}=await import('../web/render/gpu/precise.js')
const f=Math.fround

test('a screen stays a millimetre in front of the wall of a cab, 20 km from the middle of the map',()=>{
  const small=(v:T.Vector3)=>new T.Vector3(f(v.x),f(v.y),f(v.z)),left=(v:T.Vector3)=>{const r=rest(v);return new T.Vector3(f(r.x),f(r.y),f(r.z))}
  // As the shader counts it, each step in single precision.
  const seen=(at:T.Vector3,eye:T.Vector3)=>f(f(small(at).x-small(eye).x)+f(left(at).x-left(eye).x))
  let worst=0,before=0
  for(let i=0;i<500;i++){
    const wall=new T.Vector3(-20123.4567+i*.0371,31.2,8765.4),eye=wall.clone().add(new T.Vector3(1.234567,0,0)),screen=wall.clone().add(new T.Vector3(.001,0,0))
    worst=Math.max(worst,Math.abs(seen(screen,eye)-seen(wall,eye)-.001))
    before=Math.max(before,Math.abs(f(screen.x)-f(wall.x)-.001))
  }
  assert.ok(before>.0005,'single precision alone is off by '+before)
  assert.ok(worst<1e-6,'off by '+worst)
})

test('every shape is drawn from its place as seen by the eye',async()=>{
  const card=createCard(),programs:string[]=[]
  card.plug()
  const display=await createDisplay(card.canvas),device=(display as unknown as {backend:{device:{createShaderModule(plan:{code:string}):object}}}).backend.device
  const make=device.createShaderModule
  device.createShaderModule=plan=>{programs.push(plan.code);return make(plan)}
  display.setSize(320,180,false)
  const scene=new T.Scene(),eye=new T.PerspectiveCamera()
  scene.add(new T.HemisphereLight(),new T.Mesh(new T.BoxGeometry(),new T.MeshPhongMaterial()),new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),2))
  display.render(scene,eye)
  const drawn=programs.filter(code=>/@vertex/.test(code)&&/position/.test(code)&&/cameraProjectionMatrix/.test(code))
  assert.ok(drawn.length>=2,drawn.length+' shaders')
  for(const code of drawn)assert.doesNotMatch(code,/cameraViewMatrix \* \w+\.nodeUniform\d+ \)/)
})
