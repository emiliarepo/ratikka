import assert from 'node:assert/strict'
import {test} from 'node:test'
import {PerspectiveCamera} from 'three'
import {metroSight} from '../web/scene/metro-world.js'
import type {MetroJourney} from '../web/travel/metro/journey.js'
import type {ClearGround} from '../web/scene/clearance.js'

test('The metro view shows what is close, whatever the view before it cut away',()=>{
  const journey={walking:true,person:{x:0,y:0,z:0,bearing:0,pitch:0}}
  // The menu's street picture leaves the shared camera like this.
  Object.assign(globalThis,{innerWidth:1600,innerHeight:900})
  const camera=new PerspectiveCamera(66,16/9,.5,8000)
  const eyes=metroSight(journey as unknown as MetroJourney,camera,{} as ClearGround,{fov:66})
  const nearest=()=>{
    const half=Math.tan(camera.fov*Math.PI/360)
    return camera.near*Math.hypot(1,half,half*camera.aspect)
  }
  assert.equal(eyes.frame(undefined,1/60,false),'platform')
  assert.ok(nearest()<.25,'a wall at arm’s length stays whole')
  camera.near=.5
  eyes.frame(undefined,1/60,false)
  assert.ok(nearest()<.25,'also after another view has used the camera')
  journey.walking=false
  eyes.choose('cab')
  eyes.frame(undefined,1/60,false)
  assert.ok(nearest()<.12,'the cab shows what is right in front of the driver')
})

test('A Metro journey from the menu is not drawn off centre',()=>{
  Object.assign(globalThis,{innerWidth:1600,innerHeight:900})
  const camera=new PerspectiveCamera(),journey={walking:true,person:{x:0,y:0,z:0,bearing:0,pitch:0}}
  // The menu moves the tram aside to make room for its text.
  camera.setViewOffset(1600,900,-149,-31,1600,900)
  metroSight(journey as unknown as MetroJourney,camera,{} as ClearGround,{fov:66}).frame(undefined,1/60,false)
  assert.equal(camera.projectionMatrix.elements[8],0)
  assert.equal(camera.projectionMatrix.elements[9],0)
})
