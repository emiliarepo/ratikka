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

test('surveyed paired cycle lanes leave both roads and fitted tracks intact',()=>{
  const span={kind:'passage',a:0,b:40,left:14,right:13,points:[[0,2,0,1,0],[40,2,0,1,0]],
    heights:[[0,.01],[.01,0]]}
  const pairedPaths=[[[8.7,10.4,12.9],[8.5,10.3,12.8]],[[8.7,10.4,13],[8.9,10.6,13.1]]]
  type Profile={surface:{bands:[string,number,string][];rows:number[][]}}
  const [base,fit]:Profile[]=JSON.parse(run({bridges:[span,{...span,pairedPaths}],routes:{}}))
  const strips=({surface}:Profile,row:number,kind:string)=>surface.bands.flatMap(([k],i)=>
    k===kind?[surface.rows[row].slice(1+4*i,5+4*i)]:[])
  for(const i of fit.surface.rows.keys()){
    assert.deepEqual(strips(fit,i,'track'),strips(base,i,'track'))
    assert.equal(strips(fit,i,'cycle').length,2)
    assert.ok(strips(fit,i,'road').every(([a,b])=>b-a>=3))
    assert.ok(fit.surface.bands.every((_,j)=>fit.surface.rows[i][4*j+2]>fit.surface.rows[i][4*j+1]))
  }
  assert.deepEqual(strips(fit,0,'cycle').map(s=>s.slice(0,2)),[[-10.4,-8.7],[8.7,10.4]])
  assert.deepEqual(strips(fit,fit.surface.rows.length-1,'cycle').map(s=>s.slice(0,2)),[[-10.3,-8.5],[8.9,10.6]])
})
