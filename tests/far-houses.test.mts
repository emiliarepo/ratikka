import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3,type Mesh} from 'three'
import {FarHouses,readHouses} from '../web/town/far/houses.js'
import {farSight} from '../web/town/far/ground.js'
import {createSkyUniforms} from './far-sky.mjs'

/** Two houses in one square, as compiler/far_houses.py writes them. */
function file(){
  let head=JSON.stringify({version:1,square:1536,step:.25,kinds:['office','timber'],inks:[[15,0,0]],squares:[[1,-1,2,7]]})
  head+=' '.repeat(-head.length&3)
  const wide=(...n:number[])=>[...new Uint8Array(new Int16Array(n).buffer)],bytes=[...new TextEncoder().encode('RCH1'),...new Uint8Array(new Uint32Array([head.length]).buffer),...new TextEncoder().encode(head),
    ...wide(8,4),...wide(72,30),4,3,1,0,49,1,1,0,0,0,...wide(400,240,0,-240,0,40,0),...wide(400,0,120,0,0,0,40)]
  return new Uint8Array(bytes).buffer
}

test('the reader gives back every corner, and refuses a file that is cut short',()=>{
  const {squares:[s]}=readHouses(file())
  assert.deepEqual([s.x,s.z,s.houses,s.corners],[1536,-1536,2,7])
  assert.deepEqual([...s.ring],[400,400,640,400,640,520,400,520,0,0,40,0,40,40])
  assert.throws(()=>readHouses(file().slice(0,-2)))
})

test('a square comes and goes, and small houses go first',()=>{
  const list=readHouses(file()),houses=new FarHouses(createSkyUniforms())
  houses.add(list,list.squares[0])
  assert.equal(houses.count,2)
  const walls=houses.group.children[0] as unknown as {geometry:{instanceCount:number};visible:boolean}
  houses.look(new Vector3(1600,10,-1400),.001)
  assert.equal(walls.geometry.instanceCount,7)
  // From here the small one is narrower than a point of the picture, and then both are.
  houses.look(new Vector3(1600,12000,-1400),.001)
  assert.equal(walls.geometry.instanceCount,4)
  houses.look(new Vector3(1600,90000,-1400),.001)
  assert.equal(walls.visible,false)
  houses.remove(list.squares[0])
  assert.equal(houses.count,0)
  assert.equal(houses.group.children.length,0)
})

// Whoever lets go of a shared list takes it from the graphics card, while recorded draws of the other squares still read it.
test('a square that goes leaves the others what they share',()=>{
  const list=readHouses(file()),houses=new FarHouses(createSkyUniforms()),[square]=list.squares,other={...square}
  houses.add(list,square)
  houses.add(list,other)
  const [first,,second]=(houses.group.children as Mesh[]).map(({geometry})=>geometry),{position}=second.attributes,{index}=second
  assert.equal(first.attributes.position,position)
  const gone:unknown[]=[]
  first.addEventListener('dispose',({target})=>{gone.push(...Object.values(target.attributes),target.index)})
  houses.remove(square)
  assert.ok(gone.length>1)
  assert.ok(!gone.includes(position)&&!gone.includes(index))
  assert.equal(second.attributes.position,position)
})

test('one sees farther from above, but in thick air less far than in clear air',()=>{
  const clear=.0006/farSight(.0006),mist=.004/farSight(.004)
  assert.ok(farSight(.0006)>5)
  assert.ok(mist>clear)
  // High up the game's own air is too thin for the edge of the world.
  assert.ok(farSight(3.4e-5)<1)
})
