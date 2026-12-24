import test from 'node:test'
import assert from 'node:assert/strict'
import {vec3} from 'three/tsl'
import {glowPush} from '../web/render/optics/lamps.js'
import {valueOf} from './tsl-value.mjs'

test('the glow of a lamp beside the eye grows no further than from 10 m away',()=>{
  const seen=(x:number,y:number,z:number)=>valueOf(glowPush(vec3(x,y,z)))[0]*Math.hypot(x,y,z)
  for(const near of [.5,2,9.9])assert.ok(Math.abs(seen(0,near*.6,-near*.8)-10)<1e-6)
  for(const far of [10,25,80])assert.ok(Math.abs(seen(0,far*.6,-far*.8)-far)<1e-6)
})
