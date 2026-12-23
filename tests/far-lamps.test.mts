import test from 'node:test'
import assert from 'node:assert/strict'
import {DataUtils} from 'three'
import {FarLamps,over} from '../web/render/gpu/far-lamps.js'
import {hangingLights} from '../web/town/streets/hanging-lamps.js'

const plain=[1,1,1] as const
const lamp=[2,8,2,15,120,1,.5,.25] as const
/** Red, green, blue and lamp height on the ground at x, z, with the map around `mx`. */
function at(map:FarLamps,x:number,z:number,mx=0){
  const o=(Math.floor((z+640)/4)*320+Math.floor((x-mx+640)/4))*4
  return [0,1,2,3].map(k=>DataUtils.fromHalfFloat(map.picture.image.data![o+k]))
}
function filled(...lamps:(typeof lamp)[]){
  const map=new FarLamps(over(2.8,30,1.4))
  map.begin(0,0)
  for(const one of lamps)map.add(one,plain)
  map.end()
  return map
}

test('a far pool is brightest under its lamp and ends at its reach',()=>{
  const map=filled(lamp),under=at(map,2,2),side=at(map,10,2)
  assert.ok(under[0]>side[0]&&side[0]>0)
  assert.ok(Math.abs(under[1]/under[0]-.5)<.01,'its colour')
  assert.equal(under[3],8)
  assert.deepEqual(at(map,22,2),[0,0,0,0])
})

test('two pools add up, and the map keeps them in place when it moves',()=>{
  const one=filled(lamp),two=filled(lamp,lamp)
  assert.ok(Math.abs(at(two,2,2)[0]-2*at(one,2,2)[0])<.01)
  assert.equal(one.off(40,0),40)
  one.begin(61,0)
  assert.equal(one.off(0,0),0,'the old map stays until the new one is done')
  one.add(lamp,plain)
  one.end()
  assert.ok(Math.abs(at(one,2,2,60)[0]-at(two,2,2)[0]/2)<.01)
})

test('lamps far outside the map are left out',()=>{
  const map=filled([900,8,2,15,120,1,.5,.25] as unknown as typeof lamp)
  assert.ok(map.picture.image.data!.every(n=>n===0))
})

test('lamps on wires give their light without being drawn',()=>{
  assert.deepEqual(hangingLights([['a','span',10,9,20,[0,9,20],[20,9,20]]]),[[10,8.6,20,18,150,1,.87,.67]])
  assert.deepEqual(hangingLights(undefined),[])
})
