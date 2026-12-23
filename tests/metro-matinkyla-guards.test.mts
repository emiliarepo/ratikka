import assert from 'node:assert/strict'
import {test} from 'node:test'
import {gzipSync} from 'node:zlib'
import {changedFields,compareMesh,decodeTile,probe,terrainDelta} from '../qa/metro-matinkyla-guards.mjs'

const grid=193*193
const zeros=(n:number)=>Buffer.alloc(n).toString('base64')
const raw={version:1,i:-1,k:0,factor:1,ground:zeros(194**2),blocked:zeros(Math.ceil(grid/8)),
  walls:[],buildings:[],plants:[],props:[]}
const pack=(extra:object)=>gzipSync(JSON.stringify({...raw,...extra}))
const flat=()=>decodeTile(pack({h:zeros(grid*2)}),'-1_0','h')

test('equal decoded terrain survives different encodings, wrong locations and mixed encodings fail',()=>{
  const planes={hPlanes:zeros(16*Math.ceil(grid/8))}
  assert.deepEqual(changedFields(flat(),decodeTile(pack(planes),'-1_0','hPlanes')),[])
  assert.throws(()=>decodeTile(pack(planes),'0_0','hPlanes'))
  assert.throws(()=>decodeTile(pack({...planes,h:zeros(grid*2)}),'-1_0','hPlanes'))
})

test('one centimetre at an exact trench row fails independently of larger terrain changes',()=>{
  const a=flat(),b=flat()
  a.h[194]=570
  b.h[194]=569
  b.h[2]=30
  const delta=terrainDelta(a,b,[[194,570,510]])
  assert.deepEqual(delta,{changed:2,minCm:-1,maxCm:30,peak:{x:-190,z:0},trenchRows:1,
    mismatches:[{index:194,x:-191,z:1,expectedCm:570,actualCm:569}]})
  assert.deepEqual(terrainDelta(a,b,[[3,0,-1]]).mismatches,[])
  assert.throws(()=>terrainDelta(a,b,[[194,569,510]]))
})

test('a closing wall changes pedestrian collision even with the same blocked bitmap',()=>{
  const open=flat(),closed=flat()
  closed.walls=[['hall',[[[-190,0],[-188,0],[-188,4],[-190,4]]]]]
  assert.deepEqual(changedFields(open,closed),['walls'])
  assert.equal(probe(open,-190.3,1).collision,false)
  assert.equal(probe(closed,-190.3,1).collision,true)
  assert.equal(probe(closed,-190.4,1).collision,false)
})

test('tile rebasing and narrower coordinates preserve plan while exposing real vertical drift',()=>{
  const tile=(i:number,tri:Int16Array|Int32Array)=>decodeTile(pack({i,h:zeros(grid*2),
    buildings:[{id:'mall',rings:[],wide:tri instanceof Int32Array,tri:Buffer.from(tri.buffer).toString('base64')}]}),
    i+'_0','h')
  const before=tile(-1,new Int32Array([9600,0,0,9700,100,0,9700,0,10]))
  const after=tile(0,new Int16Array([-9600,0,0,-9500,109,0,-9500,0,10]))
  const mesh=compareMesh(before,after,'mall')
  assert.equal(mesh.maxPlanCm,0)
  assert.equal(mesh.maxHeightCm,9)
})
