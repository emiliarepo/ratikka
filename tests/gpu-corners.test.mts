import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBasicNodeMaterial} from 'three/webgpu'
import {Fn,instanceColor,positionGeometry,positionLocal,positionWorld,varying,varyingProperty} from 'three/tsl'
import {bePage,createCard} from './fixtures/gpu-card.mjs'

bePage()
const {createDisplay}=await import('../web/render/gpu/display.js'),{keepTint}=await import('../web/render/gpu/varyings.js')

let last=''
/** What the corners of one thing hand to its pixels. */
async function handed(thing:T.Object3D){
  const card=createCard(),programs:string[]=[]
  card.plug()
  const display=await createDisplay(card.canvas),device=(display as unknown as {backend:{device:{createShaderModule(plan:{code:string}):object}}}).backend.device
  const make=device.createShaderModule
  device.createShaderModule=plan=>{programs.push(plan.code);return make(plan)}
  display.setSize(320,180,false)
  const scene=new T.Scene()
  scene.add(new T.HemisphereLight(),thing)
  display.render(scene,new T.PerspectiveCamera())
  const drawn=programs.filter(code=>/@vertex/.test(code)&&/struct VaryingsStruct \{\s*@location/.test(code))
  assert.equal(drawn.length,1)
  last=programs.find(text=>/@fragment/.test(text)&&/v_normalViewGeometry/.test(text))??''
  const code=drawn[0]!,struct=code.match(/struct VaryingsStruct \{([\s\S]*?)\}/)?.[1]??''
  return {code,names:[...struct.matchAll(/@location\( \d+ \)[^:]*?(\w+) :/g)].map(m=>m[1])}
}
const copies=(material:T.Material)=>{
  const copy=new T.InstancedMesh(new T.BoxGeometry(),material,2)
  copy.setColorAt(0,new T.Color(1,0,0))
  return copy
}

test('one of Three\'s older materials hands over its place once',async()=>{
  const {names}=await handed(new T.Mesh(new T.BoxGeometry(),Object.assign(new T.MeshStandardMaterial(),{envMap:null})))
  assert.ok(!names.includes('v_positionWorld'),names.join())
})

test('two nodes that ask for the same value of a corner share it',async()=>{
  const material=new MeshBasicNodeMaterial()
  material.colorNode=varying(positionGeometry).add(varying(positionGeometry).yzx).add(positionGeometry.zxy).add(positionWorld)
  const {names,code}=await handed(new T.Mesh(new T.BoxGeometry(),material))
  assert.equal(names.length,2,names.join())
  assert.match(code,/varyings\.nodeVarying\d+ = position;/)
})

test('a colour that a material keeps for itself does not go to the pixels as white',async()=>{
  const kept=new MeshBasicNodeMaterial(),code=varyingProperty('vec3','ownCode')
  kept.positionNode=Fn(builder=>{code.assign(instanceColor);keepTint(builder);return positionLocal})()
  kept.colorNode=code
  assert.deepEqual((await handed(copies(kept))).names,['ownCode'])
  assert.ok((await handed(copies(new T.MeshBasicMaterial()))).names.includes('vInstanceColor'))
})

test('colours and directions travel in half precision, and are whole again in the pixel',async()=>{
  const {code}=await handed(copies(new T.MeshLambertMaterial())),pixels=last
  for(const name of ['vInstanceColor','v_normalViewGeometry']){
    assert.match(code,new RegExp(`\\b${name} : vec3<f16>`))
    assert.match(code,new RegExp(`varyings\\.${name} = vec3<f16>\\( full_${name} \\);`))
    assert.match(pixels,new RegExp(`let ${name} = vec3<f32>\\( half_${name} \\);`))
  }
  assert.match(code,/v_positionView : vec3<f32>/)
  for(const text of [code,pixels])assert.match(text,/^enable f16;$/m)
})
