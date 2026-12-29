import test from 'node:test'
import assert from 'node:assert/strict'
import {Data3DTexture,Vector3} from 'three'
import {float} from 'three/tsl'
import {coverOf,createClouds,remap} from '../web/render/clouds.js'
import {valueOf} from './tsl-value.mjs'
import {skyUniforms} from '../web/render/weather.js'
import {LOOKS,SHOWER,passingSky} from '../web/render/passing.js'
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

test('fast clouds are drawn faster, so that no picture of them moves far',()=>{
  const {clouds,u}=setup(),{now}=clouds
  let far=0
  for(let i=0;i<600;i++){
    u.cloudPhase.value+=260/60/9
    clouds.update(eye,1)
    if(i>100)far=Math.max(far,now.young.value.length())
  }
  assert.ok(far<130,`${far} m`)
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

test('a passing shower turns the sky picture by picture, never all at once',()=>{
  const {clouds,u,work}=setup()
  u.cloud.value=LOOKS.clouds.cloud
  clouds.update(eye,1)
  work.length=0
  let steps=0
  for(let t=0;t<SHOWER;t+=1/15){
    u.cloud.value=passingSky(t,'clouds')!.cloud
    clouds.update(eye,1)
    // One row of the next picture each time. Its shadows follow when it is done.
    const drawn=work.splice(0)
    assert.equal(drawn.filter(name=>name==='Clouds').length,1)
    if(drawn.includes('Cloud shadows'))steps++
  }
  assert.equal(steps,Math.floor(SHOWER*15/80))
})

test('the clouds of every weather are as they were, and none pop up between two weathers',()=>{
  for(const {cloud} of Object.values(LOOKS))if(cloud>.25)
    assert.ok(Math.abs(coverOf(cloud)-(cloud<.6?.49:.26+cloud*.62))<1e-3)
  for(let c=.25;c<1;c+=.001)assert.ok(Math.abs(coverOf(c+.001)-coverOf(c))<.005,`a step at ${c}`)
  assert.ok(coverOf(.25)<-.25)
})

test('air without clouds stays empty however few there are',()=>{
  // Under an almost clear sky the shape of a cloud would have to be more than whole. Such a place once became a solid block.
  const cloud=(shape:number,least:number)=>valueOf(remap(float(shape),least,1))[0]
  for(const least of [1,1.05,1.7])for(const shape of [0,.4,.98])assert.ok(cloud(shape,least)<=0,`${shape} of ${least}`)
  assert.equal(cloud(.75,.5),.5)
})
