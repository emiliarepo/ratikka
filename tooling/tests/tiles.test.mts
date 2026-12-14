import test from 'node:test'
import assert from 'node:assert/strict'
import {Ground,Levels,hydrate,localSurface} from '../web/core/spatial.js'
import {indexMesh,type Mesh} from '../web/core/triangles.js'
import {list} from '../web/core/rc.js'
import {decodeEdges} from '../web/edges/index.js'

const zeros=(n:number)=>Buffer.alloc(n).toString('base64')
const plain={
  version:1,i:-1,k:2,factor:1,h:zeros(193**2*2),ground:zeros(194**2),
  blocked:zeros(4657),buildings:[],props:[],plants:[[-10,0,390,3,'pine',47]]
}
const ring=[[-2,384],[-1,384],[-1,385]]
const building={id:'b1',rings:[[ring]],tri:zeros(18)}

test('tile hydration retains identity, renderer fields and optional legacy data',()=>{
  const data={...plain,buildings:[{...building}],roads:[[3,[]]]}
  const tile=hydrate(data)
  assert.ok(Object.is(tile,data))
  assert.equal(tile.key,'-1_2')
  assert.equal(tile.edgePixels,null)
  assert.ok(list(tile.roads)&&list(tile.roads[0]))
  assert.equal(tile.roads[0][0],3)
  assert.ok(tile.buildings[0].tri instanceof Int16Array)
  assert.equal(tile.buildings[0].tri.length,9)
  assert.deepEqual(localSurface(tile,-192,384),{x:-192,z:384,y:0,id:0,blocked:false,tile:'-1_2'})
  const ground=new Ground({cells:[tile.key],sea:-1,materials:['grass']},{bridges:[],platforms:[]})
  ground.tiles.set(tile.key,tile)
  assert.equal(ground.identify(-10,390).feature?.id,'seed 47')
})

test('malformed tile payloads fail at ingress',()=>{
  for(const patch of [
    {version:2},{i:.5},{factor:0},{h:zeros(3)},{ground:''},{blocked:zeros(4656)},
    {edges:42},{edges:'AQ=='},{walls:[['b1',[[]]]]},{walls:[['b1',[[...ring,[null,0]]]]]},
    {buildings:[{...building,tri:zeros(16)}]},{buildings:[{...building,rings:[1]}]},
    {plants:[[0,1,2,null,'pine',3]]},{props:[['zebra',0,1,2,3,4,null]]}
  ])assert.throws(()=>hydrate({...plain,...patch}),/RC/)
  assert.throws(()=>hydrate(null),/RC/)
})

test('edge decoder rejects truncated runs and trailing bytes',()=>{
  const n=578**2, ground=new Uint8Array(n), encoded:number[]=[]
  for(let channel=0;channel<2;channel++)
    for(let i=0;i<n;i+=256)encoded.push(0,Math.min(n-i,256)-1)
  const decode=(bytes:number[])=>decodeEdges({ground,factor:3,edges:Uint8Array.from(bytes)})
  assert.equal(decode(encoded)?.data.length,n*4)
  assert.throws(()=>decode(encoded.slice(0,-1)),/edge run/)
  assert.throws(()=>decode([...encoded,0]),/edge length/)
})

test('stacked triangles select the nearest level and retain feature IDs',()=>{
  const face=(y:number):Mesh['faces'][number]=>[6,'way-'+y,[0,y,0,16,y,0,0,y,16]]
  const mesh={faces:[face(2),face(8)]}
  const pick=indexMesh(mesh)
  assert.equal(pick(9,1)?.featureId,'way-8')
  assert.equal(pick(9,1,3)?.featureId,'way-2')
  assert.equal(pick(9,9,3),null)
  const crossing={...mesh,way:'way',outline:[[0,0],[16,0],[0,16]],rim:[],
    meshLevels:true,axis:[0,0,1,0,16,2,2,0]}
  const levels=new Levels({bridges:[],platforms:[],crossings:[crossing]})
  assert.equal(levels.secondary(9,1,3)?.featureId,'way-2')
  assert.equal(levels.secondary(9,1,5),null)
  crossing.faces[1][2].pop()
  assert.throws(()=>new Levels({bridges:[],platforms:[],crossings:[crossing]}),/geometry/)
  assert.throws(()=>new Ground({cells:[null]},{bridges:[],platforms:[]}),/metadata/)
})

test('long roofs use full centimetre offsets without overflowing short coordinates',()=>{
  const values=[-24938,283,-1390,38131,283,-1330,38131,1980,-1330]
  const tri=Buffer.from(new Int32Array(values).buffer).toString('base64')
  const tile=hydrate({...plain,buildings:[{...building,wide:true,tri}]})
  assert.ok(tile.buildings[0].tri instanceof Int32Array)
  assert.deepEqual([...tile.buildings[0].tri],values)
  for(const wide of [1,'true',null]){
    assert.throws(()=>hydrate({...plain,buildings:[{...building,wide,tri}]}))
  }
})
