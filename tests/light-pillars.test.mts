import {test} from 'node:test'
import assert from 'node:assert/strict'
import {float} from 'three/tsl'
import {thinned} from '../web/render/optics/pillars.js'
import {valueOf} from './tsl-value.mjs'

test('light pillars stay a number for an eye high above the city',()=>{
  const left=(height:number,top:number)=>valueOf(thinned(float(height),float(top)))[0]
  for(const top of [12,28,60,155]){
    for(const height of [-1500,-700,-100,-1,0])assert.equal(left(height,top),1,`${height} m`)
    assert.ok(left(top*.2,top)<.7&&left(top*.2,top)>left(top*.5,top))
    assert.equal(left(top,top),0)
  }
})
