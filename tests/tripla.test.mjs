import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createTripla,replacedIds} from '../web/landmarks/tripla/index.js'

test('Pasila has five finite batches and no daytime state left over after dusk',()=>{
  const {group,update,dispose}=createTripla()
  assert.equal(group.children.length,5)
  let released=0,triangles=0
  for(const {geometry,material} of group.children){
    triangles+=geometry.index.count/3
    for(const a of Object.values(geometry.attributes))assert.ok(a.array.every(Number.isFinite))
    assert.ok(geometry.index.array.every(i=>i<geometry.attributes.position.count))
    for(const resource of [geometry,material])resource.addEventListener('dispose',()=>released++)
  }
  // The mall, western shopfront, building site and cranes share these
  // five draws. The tower alone has its own budget in torni.test.mjs.
  assert.ok(triangles<60000)
  const lamp=group.getObjectByName('Tripla · lamp').material
  const day=lamp.emissive.clone()
  update({night:1,dt:1/20})
  assert.ok(lamp.emissive.r>day.r)
  update({night:0,dt:1/60})
  assert.ok(lamp.emissive.equals(day))
  dispose()
  assert.equal(released,10)
})

test('Station occupies its deck with a clear railway below and forecourt in front',()=>{
  const {blocks,dispose}=createTripla()
  assert.ok(blocks(-690,-3201,32))
  assert.ok(!blocks(-690,-3201,23))
  assert.ok(!blocks(-690,-3195,32))
  assert.ok(blocks(-728.514,-3162.205,32))
  assert.ok(!blocks(-728.514,-3162.205,23))
  assert.ok(blocks(-810,-3160,32))
  assert.ok(!blocks(-770,-3174,16))
  for(const [x,z] of [[-680.636,-3139.754],[-666.256,-3135.458]])assert.ok(!blocks(x,z,31.4))
  assert.equal(new Set(replacedIds).size,11)
  assert.ok(replacedIds.includes('b881427'))
  dispose()
})

test('Pasilansilta shared alignment clears the station in both directions',()=>{
  const {blocks,dispose}=createTripla()
  const {projected}=JSON.parse(readFileSync(new URL('../compiler/overrides/13.json',import.meta.url)))
  for(const route of ['13-0','13-1','11-0','11-1']){
    let checked=0
    const points=projected[route]
    for(let i=1;i<points.length;i++){
      const [,x,z,h]=points[i-1],[,X,Z,H]=points[i]
      if(x< -980||x> -580||z< -3180||z> -3050)continue
      const length=Math.hypot(X-x,Z-z)
      for(let j=0;j<length;j++){
        const f=j/length
        for(const offset of [-2,0,2]){
          assert.ok(!blocks(x+f*(X-x)+offset*(Z-z)/length,z+f*(Z-z)-offset*(X-x)/length,h+f*(H-h)),route)
        }
        checked++
      }
    }
    assert.ok(checked>280,route)
  }
  dispose()
})
