import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {test} from 'node:test'

const script=fileURLToPath(new URL('../compiler/sections.mjs',import.meta.url))
const run=(input: object)=>execFileSync(process.execPath,[script],{
  input:JSON.stringify(input), encoding:'utf8'
})

test('section compiler retains its stdin/stdout JSON contract',()=>{
  assert.equal(run({bridges:[],routes:{}}),'[]')
  const span={name:'fixture',way:'test',a:0,b:10,left:5,right:9,kind:'slab',
    points:[[0,2,0,1,0],[10,2,0,1,0]],s0:1,s1:11,r0:1,r1:11}
  const output=JSON.parse(run({bridges:[span],routes:{
    '12-0':{length:12,points:[[-1,1.9,1],[4,2.4,1],[11,3.1,1]]},
    '12-1':{length:12,points:[[11,4.1,-1],[7,3.7,-1],[-1,2.9,-1]]}
  }}))
  assert.equal(output.length,1)
  const [{heights,surface:{bands,rows}}]=output
  assert.deepEqual(heights[0],[1,0])
  assert.deepEqual(heights[heights.length-1],[2,1])
  assert.ok(bands.length>1)
  assert.equal(rows[0].length,1+4*bands.length)
  assert.equal(rows[rows.length-1][0],10)
})
