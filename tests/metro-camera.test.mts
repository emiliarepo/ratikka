import assert from 'node:assert/strict'
import {test} from 'node:test'
import {PerspectiveCamera} from 'three'
import {metroCamera} from '../web/scene/metro-camera.js'

test('The metro view shows what is close, whatever the view before it cut away',()=>{
  const journey={walking:true,person:{x:0,y:0,z:0,bearing:0,pitch:0}}
  // The menu's street picture leaves the shared camera like this.
  const camera=new PerspectiveCamera(66,16/9,.5,8000)
  const eyes=metroCamera(journey as unknown as Parameters<typeof metroCamera>[0],camera,{fov:66})
  const nearest=()=>{
    const half=Math.tan(camera.fov*Math.PI/360)
    return camera.near*Math.hypot(1,half,half*camera.aspect)
  }
  assert.equal(eyes.frame(16/9,undefined,1/60,false),'platform')
  assert.ok(nearest()<.25,'a wall at arm’s length stays whole')
  camera.near=.5
  eyes.frame(16/9,undefined,1/60,false)
  assert.ok(nearest()<.25,'also after another view has used the camera')
  journey.walking=false
  eyes.choose('cab')
  eyes.frame(16/9,undefined,1/60,false)
  assert.ok(nearest()<.12,'the cab shows what is right in front of the driver')
})
