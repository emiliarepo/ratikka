import test from 'node:test'
import assert from 'node:assert/strict'
import {DataUtils} from 'three'
import {LampMap,over} from '../web/render/gpu/far-lamps.js'
import {farStreets} from '../web/render/optics/far-streets.js'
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
  assert.deepEqual(hangingLights([['a','span',10,9,20,[0,9,20],[20,9,20]]]),[[10,8.6,20,18,150,1,.87,.67]])
  assert.deepEqual(hangingLights(undefined),[])
})

test('streets beyond the loaded tiles get one lamp to 32 m of road, and parks none',()=>{
  const dim=49,ground=new Uint8Array(dim*dim).fill(1),h=new Int16Array(dim*dim).fill(500)
  // A road along z = 80 through two tiles.
  for(let i=0;i<dim;i++)ground[10*dim+i]=7
  const guess=farStreets({x:0,z:0,dim,step:8,h,ground}),all=[...guess('0_0')!,...guess('1_0')!]
  assert.equal(all.length,12)
  assert.ok(all.every(([,y,z])=>z===80&&Math.abs(y-12.9)<1e-9))
  assert.deepEqual(guess('0_1'),[])
})

test('the list of all lamps gives the same light as the tile it was made from',()=>{
  const tile={props:[['light',-190.2,7.6,200.2,Math.PI/2,1.15],['light',-20.4,-1.2,383.8,0,1],['tree',0,0,0,0,1]],
    lamps:[['a','span',-100,9,250,[-110,9,250],[-90,9,250]]]} as unknown as Tile
  const kinds=[['post',1.15],['post',1],['span',1]]
  // In steps of 20 cm from the corner of the tile, west to east, with x and y as steps from the lamp before.
  const places=lampPlaces({version:1,tile:192,step:.2,turns:32,kinds,tiles:{'-1_1':[0,9,38,41,8, 2,451,7,290,0, 1,398,-51,959,0]}},shine)
  const sorted=(lamps:readonly (readonly (number|undefined)[])[])=>[...lamps].sort((a,b)=>a[0]!-b[0]!)
  const listed=sorted(places('-1_1')!),own=sorted(streetLights(tile))
  assert.equal(listed.length,3)
  listed.forEach((lamp,i)=>lamp.forEach((n,k)=>assert.ok(Math.abs(n!-own[i][k]!)<1e-6,i+' '+k)))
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
