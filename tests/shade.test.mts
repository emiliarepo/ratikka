import test from 'node:test'
import assert from 'node:assert/strict'
import {float,vec3} from 'three/tsl'
import {shaded} from '../web/render/optics/shade.js'
import {valueOf} from './tsl-value.mjs'

test('contact shade leaves open ground alone and deepens evenly into a corner',()=>{
  for(const colour of [[.05,.05,.05],[.8,.7,.4]] as const){
    const at=(open:number)=>valueOf(shaded(float(open),vec3(...colour)))
    for(const c of at(1))assert.ok(Math.abs(c-1)<.02,`open ground becomes ${c}`)
    for(const c of at(0))assert.ok(c<.01,`a closed corner keeps ${c}`)
    let last=[2,2,2]
    for(let open=1;open>=0;open-=.05){
      const now=at(open)
      for(const i of [0,1,2])assert.ok(now[i]<=last[i]+1e-6,`${now} after ${last}`)
      last=now
    }
  }
})
