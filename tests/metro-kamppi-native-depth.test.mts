import assert from 'node:assert/strict'
import {test} from 'node:test'
import {kamppiEastNativeSeaContains,kamppiEastNativeSeaCut} from '../web/stations/metro/kamppi/east-native-frame.js'
import {eastHalf,eastHeight,eastRun,narinkkaWorld,narinkkaStart} from '../web/stations/metro/kamppi/east-fit.js'
import {eastPath,eastLiftCentre,eastLiftEntry} from './fixtures/kamppi-routes.mjs'
import {eastLiftDepth,eastLiftU,eastLiftV,eastOtherLiftU} from '../web/stations/metro/kamppi/east-lift-fit.js'

test('the required local water exclusion is only both deep cars and actual sloped Gekko air',()=>{
  const [x,,z]=eastLiftCentre(0)
  assert(kamppiEastNativeSeaContains(x,z))
  const [a,,b]=narinkkaWorld([eastOtherLiftU,.20,eastLiftV])
  assert(kamppiEastNativeSeaContains(a,b))
  for(const q of [eastLiftEntry(0),eastLiftEntry(1),narinkkaStart,
      narinkkaWorld([eastLiftU,.20,eastLiftV-eastLiftDepth-.14])]){
    assert(!kamppiEastNativeSeaContains(q[0],q[2]),q.join('/'))
  }
  let bank=0
  const linear=eastHeight(19)-eastHeight(18)
  for(let d=0;d<=eastRun;d+=.075){
    const [x,,z]=eastPath(d),at=kamppiEastNativeSeaContains(x,z)
    if(at){
      bank++
      assert(d>14&&d<26,'water only intersects the midbank, not the real E or M combs')
      assert(Math.abs(eastHeight(d)-(eastHeight(18)+linear*(d-18)))<1e-6)
    }
    const [a,,b]=eastPath(d,eastHalf+.12)
    assert(!kamppiEastNativeSeaContains(a,b))
  }
  assert(bank>55&&bank<95)
  const shader=kamppiEastNativeSeaCut()
  assert.equal(shader.match(/discard;/g)?.length,2)
  assert.match(shader,/sqrt\(max\(0\.,1\.-keastW/)
})
