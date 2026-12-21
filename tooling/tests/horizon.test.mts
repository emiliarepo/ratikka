import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {Color,Group,Mesh} from 'three'
import {decodeHorizon,readPage} from '../web/view/horizon.js'
import {horizonData} from '../web/view/scene-data.js'
import {terrainKit} from '../web/view/terrain.js'
import {makeHorizon} from '../web/view/buildings.js'
import type {HorizonData} from '../web/view/distant.js'

const base64=(data:Uint8Array|Int16Array)=>Buffer.from(data.buffer,data.byteOffset,data.byteLength).toString('base64')
const encode=(value:unknown)=>new TextEncoder().encode(JSON.stringify(value)).buffer
const heights=Int16Array.from({length:193*193},(_,i)=>i%193<74&&Math.floor(i/193)<74?-10:i%500)
const ground=Uint8Array.from(heights,(_,i)=>i%24)
const city:HorizonData={
  skyline:{'0_0':[[1,8,'office',[0,0,10,0,10,10,0,10],'[Töölö]"\\]'.repeat(8000),1]]},
  crowns:{'0_0':base64(new Int16Array([500,310,400,687,2]))},
}
const pack={version:1,step:8,h:base64(heights),ground:base64(ground),...city}

test('raw and gzipped horizon preserve grids, nested skyline rows and trees across chunks',async()=>{
  for(const input of [encode(pack),Uint8Array.from(gzipSync(new Uint8Array(encode(pack)))).buffer]){
    const size=input.byteLength
    const data=await decodeHorizon(input)
    assert.equal(input.byteLength,size)
    assert.ok(horizonData(data))
    assert.deepEqual(data.h,heights)
    assert.deepEqual(data.ground,ground)
    assert.deepEqual(data.skyline['0_0'].rows(),city.skyline['0_0'])
    assert.deepEqual(data.crowns['0_0'],new Int16Array([500,310,400,687,2]))
  }
})

test('binary terrain, skyline and crowns match ordinary packs after a return trip',async()=>{
  const packed=await decodeHorizon(encode(pack))
  const run=(source:typeof packed|typeof pack)=>{
    const kit=terrainKit({bounds:[0,0,1536,1536]},source,{u:{}})
    const canopies:unknown[]=[]
    const horizon=makeHorizon(source,{u:{skyMid:{value:new Color()},night:{value:0},snow:{value:0}}},
      {makeTile(items){canopies.push(items);return new Group()}},true)
    function visit(x:number){
      kit.cull(x,x,2000)
      horizon.update(x,x,new Set(),1450,true)
      return [kit.distant,horizon.root].map(group=>group.children.map(mesh=>{
        assert.ok(mesh instanceof Mesh)
        return mesh.geometry.attributes.position.array
      }))
    }
    const first=visit(0)
    assert.equal(first[0].length,8)
    assert.equal(first[1].length,1)
    assert.deepEqual(visit(6000),[[],[]])
    assert.deepEqual(visit(0),first)
    assert.equal(canopies.length,2)
    return {first,canopies}
  }
  assert.deepEqual(run(packed),run(pack))
})

test('the mobile reader rejects incomplete packs and invalid rows before drawing',async()=>{
  await assert.rejects(decodeHorizon(encode(pack).slice(0,-1)))
  await assert.rejects(decodeHorizon(encode({...pack,skyline:{'0_0':[[1,8,'office',{},'id']]}})))
  await assert.rejects(decodeHorizon(encode({...pack,step:0})))
  const short=await decodeHorizon(encode({...pack,ground:''}))
  assert.throws(()=>terrainKit({bounds:[0,0,1536,1536]},short,{u:{}}),/dimensions/)
})

test('odd UTF-8 skyline spans share one page with aligned tree views',async()=>{
  const row=[1,8,'office',[0,0,10,0,10,10,0,10],'Töölö',1]
  if(encode([row]).byteLength%2===0)row[4]+='x'
  const trees=city.crowns!['0_0']
  const data=await decodeHorizon(encode({...pack,skyline:{'0_0':[row],'1_0':[]},
    crowns:{'0_0':trees,'2_0':trees}}),true)
  const page=data.pages?.get('0_0')
  assert.ok(page)
  const [both,sky,forest]=await readPage(page)
  assert.deepEqual(both.items?.rows(),[row])
  assert.deepEqual(sky.items?.rows(),[])
  assert.deepEqual(forest.payload,new Int16Array([500,310,400,687,2]))
  assert.equal(forest.payload?.buffer,both.items?.json.buffer)
  assert.equal(sky.payload,undefined)
  assert.equal(forest.items,undefined)
})

for(const mobile of [false,true])test(`restore evicted scenery after a cancelled visit (mobile=${mobile})`,async()=>{
  const data=await decodeHorizon(encode({...pack,skyline:{...city.skyline,'-16_-16':city.skyline['0_0']}}),true)
  assert.equal(data.pages?.size,2)
  const trees:unknown[]=[]
  const h=makeHorizon(data,{u:{skyMid:{value:new Color()},night:{value:0},snow:{value:0}}},
    {makeTile(items){trees.push(items);return new Group()}},true,new Set(),mobile)
  const visit=(x:number)=>h.update(x,x,new Set(),400,mobile)
  visit(-3000)
  visit(0)
  await h.ready()
  h.pump(Infinity)
  assert.deepEqual([...h.byKey.keys()],['0_0'])
  assert.equal(trees.length,1)
  visit(-3000)
  await h.ready()
  assert.deepEqual([...h.byKey.keys()],['-16_-16'])
  visit(0)
  await h.ready()
  h.pump(Infinity)
  assert.deepEqual([...h.byKey.keys()],['0_0'])
  assert.equal(trees.length,2)
  assert.deepEqual(trees[1],trees[0])
})
