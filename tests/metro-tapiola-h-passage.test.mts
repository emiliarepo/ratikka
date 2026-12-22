import assert from 'node:assert/strict'
import {test} from 'node:test'
import {PassageWalk} from './fixtures/passage-walk.mjs'
import {H_DECK_START,H_POINT,H_PLATFORM_LANDING,tapiolaHRoute,tapiolaH} from '../web/stations/metro/tapiola/h-route.js'
import {makeHelmaSurface} from '../web/stations/metro/tapiola/helma-surface.js'
import {hFaces} from '../web/stations/metro/tapiola/h-deck-faces.js'
import type {Station} from '../web/stations/parts/platforms/frame.js'

const fixture:Station={id:'2000103',fi:'Tapiola',sv:'Hagalund',platform:[
  [-7929.106,-24,-565.858],[-7842.311,-24,-589.660],[-7846.701,-24,-605.606],[-7933.408,-24,-581.489]],
  entrances:[{id:tapiolaH,label:'H',x:H_POINT[0],y:H_POINT[1],z:H_POINT[2],landing:H_PLATFORM_LANDING}]}
const rawSurface=makeHelmaSurface(hFaces)

test('the selected raised entrance point has a capsule-width, level-specific street approach',()=>{
  let t:typeof H_DECK_START=H_DECK_START
  for(let i=1;i<=75;i++){
    const f=i/75,x=H_DECK_START[0]+(H_POINT[0]-H_DECK_START[0])*f,z=H_DECK_START[2]+(H_POINT[2]-H_DECK_START[2])*f
    const next=rawSurface.move(t,x,z)
    assert.ok(next, 'sill approach '+i)
    assert.equal(rawSurface.contact([x,4.61,z]),undefined)
    t=next
  }
  assert.ok(Math.abs(t[1]-H_POINT[1])<.0001)
})

test('normal movement stops at both lift doors, crosses slowly after an explicit action, and resumes both ways',()=>{
  const route=tapiolaHRoute(fixture),l=route.lift
  assert.ok(l.duration>12&&l.duration<15)
  for(const inbound of [true,false])for(const hz of [15,30,60]){
    const p={...(inbound?route.sample(0):route.sample(route.length)),pitch:0}
    const q=new PassageWalk(route,tapiolaH,inbound,p)
    assert.equal(q.useLift(),false)
    let frames=0
    const step=()=>q.step(p,{forward:1},1/hz)
    while(!q.liftPrompt&&frames++<130*hz)step()
    assert.equal(q.s,inbound?l.top:l.bottom)
    const initial=p.y
    for(let i=0;i<hz;i++)step()
    assert.equal(p.y,initial,'holding W does not board or cross the closed edge')
    assert.ok(q.useLift())
    assert.equal(q.useLift(),false)
    const x0=p.x,z0=p.z;let first=initial
    while(q.liftGoing&&frames++<150*hz){
      step();assert.ok(Math.abs(p.x-x0)<.001&&Math.abs(p.z-z0)<.001)
      assert.ok(Math.abs(p.y-first)<.26)
      assert.ok(inbound?p.y<=first+1e-10:p.y>=first-1e-10)
      first=p.y
    }
    assert.equal(q.s,inbound?l.bottom:l.top)
    while(!q.reached&&frames++<190*hz)step()
    assert.equal(q.reached,inbound?'platform':'street')
    const expected=inbound?H_PLATFORM_LANDING:H_POINT
    assert.ok(Math.hypot(p.x-expected[0],p.y-expected[1],p.z-expected[2])<.001)
  }
})
