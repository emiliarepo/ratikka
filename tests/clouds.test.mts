import test from 'node:test'
import assert from 'node:assert/strict'
import {Data3DTexture,Vector3} from 'three'
import {createClouds} from '../web/render/clouds.js'
import {skyUniforms} from '../web/render/weather.js'
import type {Display} from '../web/render/gpu/display.js'

function setup(){
  const u=skyUniforms(),work:string[]=[]
  const display={compute:(node:{name:string})=>{work.push(node.name)}} as unknown as Display
  u.film.value=1
  u.cloud.value=.59
  u.sunDir.value.set(.3,.6,.2)
  return {u,work,clouds:createClouds(display,u,new Data3DTexture(new Uint8Array(1),1,1,1))}
}
const eye=new Vector3()

test('no picture of the sky is drawn while it is on show',()=>{
  const {clouds,u}=setup(),{now}=clouds
  for(let i=0;i<500;i++){
    u.cloudPhase.value+=.01
    clouds.update(eye,1)
    assert.ok(now.picture.value!==now.oldAt.value||now.blend.value===1)
    assert.notEqual(now.picture.value,now.youngAt.value)
  }
})

test('clouds drift by the clock alone, also where one picture takes over from another',()=>{
  const {clouds,u}=setup(),{now}=clouds
  // Where a cloud of the first picture stands in each later picture, seen from the ground.
  let place=0,before=0,turns=0
  clouds.update(eye,1)
  let shown=now.youngAt.value
  for(let i=0;i<500;i++){
    u.cloudPhase.value+=i<250?.01:.6
    clouds.update(eye,1)
    if(now.youngAt.value!==shown){
      // The picture that was the newer one is the older one now, and has not jumped.
      assert.equal(now.oldAt.value,shown)
      shown=now.youngAt.value
      assert.ok(now.blend.value<.05)
      place=0
      before=now.young.value.length()
      turns++
      continue
    }
    place=now.young.value.length()
    const step=place-before
    if(i)assert.ok(Math.abs(step-(i<250?.01:.6)*9*Math.hypot(.93,.37))<1e-6)
    before=place
  }
  assert.ok(turns>3)
})

test('a new weather redraws the sky at once, and a clear sky costs nothing',()=>{
  const {clouds,u,work}=setup()
  clouds.update(eye,1)
  assert.deepEqual(work.splice(0),['Cloud shapes','Clouds','Cloud shadows'])
  clouds.update(eye,1)
  assert.deepEqual(work.splice(0),['Clouds'])
  u.cloud.value=.934
  clouds.update(eye,1)
  assert.deepEqual(work.splice(0),['Clouds','Cloud shadows'])
  u.cloud.value=.23
  clouds.update(eye,1)
  assert.deepEqual(work.splice(0),[])
  assert.equal(clouds.shading.value,0)
})
