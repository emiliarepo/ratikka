import test from 'node:test'
import assert from 'node:assert/strict'
import type {DataTexture} from 'three'
import {createLand,dryCells} from '../web/render/land.js'

const flat=(height:number)=>new Int16Array(193**2).fill(height)
const tile=(i:number,k:number,h:Int16Array<ArrayBuffer>)=>({tile:{i,k,h}})
/** The same lookup as the shader. */
function dry({uniforms}:ReturnType<typeof createLand>,x:number,z:number){
  const {data,width}=(uniforms.land.value as DataTexture).image,{x:u,y:v}=uniforms.landFrom.value
  const i=Math.floor(x/3),k=Math.floor(z/3)
  if(i<u||k<v||i>=u+width||k>=v+width||!data)return false
  return data[4*((k&width-1)*width+(i&width-1))]>0
}

test('A cell is dry only when all of its ground is above the sea',()=>{
  const h=flat(300),out=new Uint8Array(64*64)
  dryCells(h,20,out)
  assert.ok(out.every(v=>v===255))
  // One sample on a shared corner wets all four cells around it.
  h[30*193+60]=20
  dryCells(h,20,out)
  assert.deepEqual([...out.keys()].filter(n=>!out[n]),[9*64+19,9*64+20,10*64+19,10*64+20])
  dryCells(flat(-150),20,out)
  assert.ok(out.every(v=>v===0))
})

test('Land follows the eye and the loaded tiles, on both sides of the origin',()=>{
  const land=createLand(.2),active=new Map([['-1_0',tile(-1,0,flat(900))],['0_0',tile(0,0,flat(-200))]])
  land.update({x:5,z:5},active,1,true)
  assert.equal(dry(land,-10,10),true)
  assert.equal(dry(land,10,10),false,'sea bed')
  assert.equal(dry(land,-10,-10),false,'no tile here yet')
  active.set('-1_-1',tile(-1,-1,flat(900)))
  land.update({x:5,z:5},active,2,true)
  assert.equal(dry(land,-10,-10),true)
  // Eight tiles on, the same slots belong to other ground.
  land.update({x:5+8*192,z:5},active,2,true)
  assert.equal(dry(land,-10+8*192,10),false)
  assert.equal(dry(land,-10,10),false)
  land.update({x:5,z:5},active,2,true)
  assert.equal(dry(land,-10,10),true)
  active.delete('-1_0')
  land.update({x:5,z:5},active,3,true)
  assert.equal(dry(land,-10,10),false)
})

test('Nothing is copied while the eye stays in one tile',()=>{
  const land=createLand(.2),active=new Map([['0_0',tile(0,0,flat(500))]])
  land.update({x:5,z:5},active,1,true)
  const {version}=land.uniforms.land.value
  land.update({x:90,z:150},active,1,true)
  land.update({x:90,z:150},active,2,true)
  assert.equal(land.uniforms.land.value.version,version)
})

test('The sea is whole for an eye above the ground',()=>{
  const land=createLand(.2),active=new Map([['0_0',tile(0,0,flat(500))]])
  assert.equal(land.uniforms.underground.value,false)
  land.update({x:5,z:5},active,1,true)
  assert.equal(land.uniforms.underground.value,true)
  // The switch follows the eye at once, also when nothing else has changed.
  land.update({x:5,z:5},active,1,false)
  assert.equal(land.uniforms.underground.value,false)
})

test('water inherits its bed from the bank, while a quay stays deep',()=>{
  const land=createLand(.2),h=flat(34),dim=194,ground=new Uint8Array(dim*dim)
  const {image}=land.uniforms.land.value as DataTexture
  for(const [id,bed] of [[5,[252,0,0]],[4,[0,252,0]],[1,[0,0,252]],[17,[0,0,0]]] as const){
    ground.fill(id)
    land.update({x:1,z:1},new Map([['0_0',{tile:{i:0,k:0,h,ground,dim,factor:1}}]]),id,false)
    assert.deepEqual(Array.from(image.data!.slice(0,4)),[255,...bed])
  }
  land.update({x:1,z:1},new Map(),18,false)
  assert.deepEqual(Array.from(image.data!.slice(0,4)),[0,0,0,0])
})

test('a sealed station spreads the shore over frames and an open exit catches up at once',()=>{
  const land=createLand(.2),eye={x:5,z:5}
  const active=new Map([0,1,2].map(i=>[i+'_0',tile(i,0,flat(500))]))
  const shore=()=>[0,1,2].map(i=>dry(land,i*192+10,10))
  land.update(eye,active,1,true,true)
  assert.deepEqual(shore(),[true,false,false])
  land.update(eye,active,1,true,true)
  assert.deepEqual(shore(),[true,true,false])
  land.update(eye,active,1,true)
  assert.deepEqual(shore(),[true,true,true])
  land.dispose()
})
