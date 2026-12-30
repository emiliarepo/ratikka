import test from 'node:test'
import assert from 'node:assert/strict'
import {DataUtils,type InstancedBufferGeometry} from 'three'
import {float} from 'three/tsl'
import {FarLamps,LampMap} from '../web/render/gpu/far-lamps.js'
import {over} from '../web/render/gpu/street-pool.js'
import {createDistantLamps} from '../web/render/optics/distant-lamps.js'
import type {Lamp} from '../web/render/optics/lamps.js'
import {lampPlaces} from '../web/render/optics/lamp-places.js'
import {shine,streetLights} from '../web/scene/street.js'
import type {Tile} from '../web/town/ground/spatial.js'
import {buildSupports} from '../web/town/track/wires/index.js'
import {hangingLights} from '../web/town/streets/hanging-lamps.js'

const lamp=[2,8,2,15,120,1,.5,.25] as const
/** Red, green, blue and red times the lamp height on the ground at x, z, with the map around `mx`. */
function at(map:LampMap,x:number,z:number,mx=0){
  const o=(Math.floor((z+640)/4)*320+Math.floor((x-mx+640)/4))*4
  return [0,1,2,3].map(k=>DataUtils.fromHalfFloat(map.picture.image.data![o+k]))
}
function filled(...lamps:(typeof lamp)[]){
  const map=new LampMap(4,over(2.8,30,1.4))
  map.begin(0,0)
  for(const one of lamps)map.add(one)
  map.end()
  return map
}

test('both maps light the first night view, even near the centre of the city',()=>{
  const layer={visible:true}
  const city={layers:{objects:layer,buildings:layer,landmarks:layer},active:new Map(),square:[],
    poles:[[202,8,2,15,120,1,1,1],[1080,8,2,15,120,1,1,1]] as const}
  for(const x of [240,0]){
    const far=new FarLamps(over(2.8,30,1.4))
    const lights=createDistantLamps({initTexture(){}},city,far,float(0),2500)
    const data=far.near.picture.image.data!,half=data.length/2
    lights.update({x,z:0},0)
    assert.ok(!data.some(Boolean))
    lights.update({x,z:0},1)
    assert.ok(data.subarray(0,half).some(Boolean),`near light at ${x}`)
    assert.ok(data.subarray(half).some(Boolean),`wide light at ${x}`)
    lights.dispose()
  }
})

test('a look over the city shows a dot for every lamp, also for those that stand on a post',()=>{
  const layer={visible:true},lights:Lamp[]=[lamp,[90,8,40,15,120,1,.5,.25]]
  const city={layers:{objects:layer,buildings:layer,landmarks:layer},active:new Map([['0_0',{tile:{x:0,z:0},lights,level:0}]]),square:[]}
  const far=new FarLamps(over(2.8,30,1.4)),distant=createDistantLamps({initTexture(){}},city,far,float(0),2500)
  const dots=()=>(distant.dots.geometry as InstancedBufferGeometry).instanceCount
  distant.update({x:0,z:0},1)
  assert.equal(dots(),0)
  distant.update({x:0,z:-1200},1,{over:{x:0,z:0,sight:2,shutter:3,iris:.7,above:1,pools:1.5,dim:1,arcs:0}})
  assert.equal(dots(),2)
  assert.equal(far.level.value,1.5)
  assert.equal(far.above.value,1,'pools stay apart')
  distant.update({x:0,z:0},1)
  assert.equal(dots(),0,'and none in the street again')
  assert.deepEqual([far.level.value,far.above.value],[1,0])
  distant.dispose()
})

test('a far pool is brightest under its lamp and ends at its reach',()=>{
  const map=filled(lamp),under=at(map,2,2),side=at(map,10,2)
  assert.ok(under[0]>side[0]&&side[0]>0)
  assert.ok(Math.abs(under[1]/under[0]-.5)<.01,'its colour')
  assert.ok(Math.abs(under[3]/under[0]-8)<.02,'its height')
  assert.deepEqual(at(map,22,2),[0,0,0,0])
})

test('two pools add up, and the map keeps them in place when it moves',()=>{
  const one=filled(lamp),two=filled(lamp,lamp)
  assert.ok(Math.abs(at(two,2,2)[0]-2*at(one,2,2)[0])<.01)
  assert.equal(one.off(40,0),40)
  one.begin(61,0)
  assert.equal(one.off(0,0),0,'the old map stays until the new one is done')
  one.add(lamp)
  one.end()
  assert.ok(Math.abs(at(one,2,2,60)[0]-at(two,2,2)[0]/2)<.01)
})

test('lamps far outside the map are left out',()=>{
  const map=filled([900,8,2,15,120,1,.5,.25] as unknown as typeof lamp)
  assert.ok(map.picture.image.data!.every(n=>n===0))
})

test('lamps on wires give their light without being drawn',()=>{
  assert.deepEqual(hangingLights([['a','span',10,9,20,[0,9,20],[20,9,20]]]),[[10,8.6,20,18,150,.95,.92,.88]])
  assert.deepEqual(hangingLights(undefined),[])
})

test('the list of all lamps gives the same light as the tile it was made from',()=>{
  const tile={props:[['light',-190.2,7.6,200.2,Math.PI/2,1.15],['light',-20.4,-1.2,383.8,0,1],['tree',0,0,0,0,1]],
    lamps:[['a','span',-100,9,250,[-110,9,250],[-90,9,250]]]} as unknown as Tile
  const kinds=[['post',1.15],['post',1],['span',1]]
  // In steps of 20 cm from the corner of the tile, west to east, with x and y as steps from the lamp before.
  const places=lampPlaces({version:1,tile:192,step:.2,turns:32,kinds,tiles:{'-1_1':[0,9,38,41,8, 2,451,7,290,0, 1,398,-51,959,0]}},shine)
  const sorted=(lamps:readonly Lamp[])=>lamps.map(([x,y,z,reach,power,r,g,b])=>[x,y,z,reach,power,r,g,b]).sort((a,b)=>a[0]-b[0])
  const listed=sorted(places('-1_1')!),own=sorted(streetLights(tile))
  assert.equal(listed.length,3)
  listed.forEach((lamp,i)=>lamp.forEach((n,k)=>assert.ok(Math.abs(n-own[i][k])<1e-6,i+' '+k)))
  assert.deepEqual(places('5_5'),[])
  assert.throws(()=>lampPlaces({version:2},shine),/Bad RC lamp places/)
})

test('lamps on the poles of the wires stand at both ends of the arm',()=>{
  const heads:[number,number,number][]=[]
  const route={key:'12-0',step:1,length:200,points:Array.from({length:201},(_,i)=>[i,20,0]),pose:(s:number)=>({x:s,y:20,z:0,tx:1,tz:0})}
  const poles=[{s:40,bases:[[40,20,0]],median:true},{s:80,bases:[[80,20,5]]}]
  buildSupports({'12-0':route},poles,()=>{},null,undefined,undefined,undefined,undefined,undefined,heads as never)
  assert.equal(heads.length,2)
  assert.ok(heads.every(([x,y])=>Math.abs(x-40)<1e-6&&y>28&&y<31))
  assert.deepEqual(heads.map(([,,z])=>Math.abs(z)),[2.19,2.19])
})

test('both lamp scales share one binding and refreshing either preserves the other',()=>{
  const {near,wide}=new FarLamps(over(2.8,30,1.4))
  assert.equal(near.picture,wide.picture)
  const data=near.picture.image.data!,half=data.length/2
  for(const map of [near,wide]){
    map.begin(0,0)
    map.add(lamp)
    map.end()
  }
  assert.ok(at(near,2,2)[0]>0)
  assert.ok(data.subarray(half).some(Boolean))
  near.begin(0,0)
  near.end()
  assert.ok(!data.subarray(0,half).some(Boolean))
  assert.ok(data.subarray(half).some(Boolean))
})

test('park lanterns and street arms use the same height and light across districts',()=>{
  for(const x of [-8000,200,700]){
    const path=shine('post',.62,x,0,0,0)!,street=shine('post',1,x,0,0,0)!
    assert.equal(path[1],5.04)
    assert.equal(street[1],7.89)
    assert.ok(path[6]<street[6])
    const tile={props:[['light',x,0,0,0,.62],['light',x,0,0,0,1]]} as unknown as Tile
    assert.deepEqual(streetLights(tile),[path,street])
  }
})
