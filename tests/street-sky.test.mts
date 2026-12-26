import test from 'node:test'
import assert from 'node:assert/strict'
import {streetSky} from '../web/render/street-sky.js'

function block(x:number){
  const tile={x,z:0,h:new Int16Array(193*193).fill(600),plants:[]}
  const skyline=new Float32Array(48*48).fill(-99)
  return {tile,house:{userData:{skyline}}}
}
function scene(){
  const sky=streetSky(),west=block(-192),east=block(0)
  const city=new Map([['-1_0',west],['0_0',east]])
  function settle(version:number,x=0){
    for(let i=0;i<16;i++)sky.update(city,{x,z:64},version)
  }
  function at(x:number){
    const {width,height,data}=sky.map.image
    assert.ok(data)
    const index=4*((height/2)*width+width/2+Math.floor((x-sky.centre.value.x)/4))
    return Array.from(data.slice(index,index+4))
  }
  return {sky,city,east,west,settle,at}
}
test('a street sees both sides across the tile seam and more sky on the upper floors',()=>{
  const {east,west,settle,at}=scene()
  for(let j=0;j<48;j++){
    west.house.userData.skyline[48*j+45]=26
    east.house.userData.skyline[48*j+2]=26
  }
  settle(1)
  const [street,upper,level]=at(2)
  assert.deepEqual(at(-2),at(2))
  assert.ok(street>upper&&upper>0)
  assert.equal(level,76)
  assert.ok(at(66)[0]<upper)
  settle(1,64)
  assert.equal(at(2)[0],street)
})
test('unloading a neighbour replaces the whole picture once, then leaves it alone',()=>{
  const {sky,west,city,settle,at}=scene()
  west.house.userData.skyline.fill(26)
  settle(1)
  const shaded=at(2),version=sky.map.version
  assert.ok(shaded[0]>0)
  city.delete('-1_0')
  sky.update(city,{x:0,z:64},2)
  assert.deepEqual(at(2),shaded)
  settle(2)
  assert.equal(at(2)[0],0)
  settle(3)
  assert.equal(sky.map.version,version+1)
})
