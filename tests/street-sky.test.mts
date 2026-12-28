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

test('panes keep the same wall, lamp and tree when the street map recentres',()=>{
  const sky=streetSky(),east=block(0)
  const walls=new Uint8Array(48*48*4),planes=new Uint8Array(walls.length)
  const cell=4*(16*48+2)
  walls.set([194,128,95,255],cell)
  planes.set([1,128,128,82],cell)
  const active=new Map([['0_0',{
    tile:{...east.tile,plants:[[18,6,66,12] as const]},
    house:{userData:{walls,planes}},lights:[[26,13,66] as const]
  }]])
  for(const x of [0,64,-64]){
    for(let i=0;i<8;i++)sky.update(active,{x,z:64},1)
    const {width,data}=sky.map.image
    assert(data)
    const index=4*(48*width+48+2-x/4),geometry=index+8*width*width
    assert.deepEqual(Array.from(data.slice(index,index+4)),[194,128,95,82])
    assert.deepEqual(Array.from(data.slice(geometry,geometry+4)),[1,128,128,44])
    assert.equal(data[index+11],255)
    assert.equal(data[index+19],254)
  }
  active.clear()
  for(let i=0;i<8;i++)sky.update(active,{x:-64,z:64},2)
  assert.equal(sky.map.image.data!.slice(0,96*96*4).some(Boolean),false)
})

test('the ground sees more sky at both ends of a covered passage than in its middle',()=>{
  const {east,settle,at}=scene()
  const roof=east.house.userData.skyline
  for(let j=0;j<48;j++)roof.fill(26,48*j+2,48*j+9)
  settle(1)
  const middle=at(22)[0]
  assert.ok(at(10)[0]<middle&&at(34)[0]<middle)
  assert.ok(at(6)[0]<at(10)[0]&&at(38)[0]<at(34)[0])
})

test('the same wall and pavement retain their samples when the sky map advances 64 m',()=>{
  const {east,settle,at}=scene()
  for(let j=0;j<48;j++)east.house.userData.skyline[48*j+29]=28
  settle(1)
  const before=at(110)
  assert.ok(before[0]>0)
  settle(1,64)
  assert.deepEqual(at(110),before)
})
