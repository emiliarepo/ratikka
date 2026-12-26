import {contains,projectedY} from '../web/core/triangles.js'
import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {gzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'

interface TerrainProbe{
  peak:number|null
  clashes:number
  samples:number
  missing:number
  missingAtLanding:number
  firstMissing?:{lane:string}
}
interface ReportRow{end:number;h:TerrainProbe[]}
function record(value:unknown):value is Record<string,unknown>{
  return typeof value==='object'&&value!==null&&!Array.isArray(value)
}
function probe(value:unknown):value is TerrainProbe{
  if(!record(value))return false
  return (value.peak===null||typeof value.peak==='number')&&
    typeof value.clashes==='number'&&typeof value.samples==='number'&&
    typeof value.missing==='number'&&typeof value.missingAtLanding==='number'&&
    (value.firstMissing===undefined||(record(value.firstMissing)&&typeof value.firstMissing.lane==='string'))
}
function row(value:unknown):value is ReportRow{
  return record(value)&&typeof value.end==='number'&&Array.isArray(value.h)&&value.h.every(probe)
}

const cli=fileURLToPath(new URL('../qa/decks.mjs',import.meta.url))
function audit(t:TestContext,cells:string[],cm=0,spans=true,spanLength=4){
  const web=mkdtempSync(join(tmpdir(),'ratikka-decks-'))
  t.after(()=>rmSync(web,{recursive:true,force:true}))
  mkdirSync(join(web,'town','bridges'),{recursive:true})
  mkdirSync(join(web,'city','tiles'),{recursive:true})
  const put=(name:string,data:Buffer|string)=>writeFileSync(join(web,name),data)
  const pack=(name:string,data:unknown)=>put(name,gzipSync(JSON.stringify(data)))
  put('package.json','{"type":"module"}')
  put('town/bridges/frame.js','export const frame=(_,s)=>(r,y)=>[s-2,y,r]')
  put('town/bridges/profile.js',`export const length=()=>${spanLength}; export const profile=()=>({strips:[{a:1,b:2,low:1,high:1,kind:'walk'}]})`)
  put('town/bridges/fit.js','export const fitBridges=bridges=>bridges')
  put('city/city.json',JSON.stringify({tileSize:4,cells}))
  pack('city/paths.rc',{bridges:spans?[{name:'fixture'}]:[],routes:{}})
  const heights=Buffer.alloc(50)
  for(let i=0;i<25;i++)heights.writeInt16LE(cm,i*2)
  for(const key of cells)pack('city/tiles/'+key+'.rc',{h:heights.toString('base64')})
  const p=spawnSync(process.execPath,[cli,web,'--json','--strict'],{encoding:'utf8'})
  assert.equal(p.stderr,'')
  const rows:unknown=JSON.parse(p.stdout)
  assert.ok(Array.isArray(rows)&&rows.every(row))
  return {status:p.status,rows}
}
test('checks both ends on opposite sides of a tile boundary',t=>{
  const {status,rows}=audit(t,['-1_0','0_0'])
  assert.equal(status,0)
  assert.deepEqual(rows.map(r=>r.end),[0,1])
  assert.ok(rows.every(r=>r.h.every(s=>s.peak===-1&&s.samples>0&&s.missing===0)))
})
test('unpacked landing is unknown, not low ground or a clean strict result',t=>{
  const {status,rows}=audit(t,['-1_0'])
  assert.equal(status,1)
  assert.ok(rows[0].h.every(s=>s.samples>0&&s.missing===0))
  assert.ok(rows[1].h.every(s=>s.samples===0&&s.clashes===0&&s.missing>0&&s.peak===null&&s.firstMissing?.lane==='walk'))
})
test('higher terrain is a genuine clash; an empty selection is not a pass',t=>{
  const result=audit(t,['-1_0','0_0'],120)
  assert.equal(result.status,1)
  assert.ok(result.rows.every(r=>r.h.every(s=>s.clashes===s.samples&&s.peak!==null&&s.peak>0)))
  assert.equal(audit(t,[],0,false).status,1)
})
test('missing interior ground is reported but does not fail aligned landings',t=>{
  const result=audit(t,Array.from({length:8},(_,i)=>i-1).filter(i=>i!==2).map(i=>i+'_0'),0,true,28)
  assert.equal(result.status,0)
  assert.ok(result.rows.some(r=>r.h.some(s=>s.missing>0)))
  assert.ok(result.rows.every(r=>r.h.every(s=>s.missingAtLanding===0)))
})

test('plans and raised floors agree at a concave edge and ignore the height of the vertices',()=>{
  const plan=[[0,0],[4,0],[4,1],[1,1],[1,4],[0,4]]
  const floor=plan.map(([x,z])=>[x,10+x,z])
  for(const [x,z,expected] of [[0,0,true],[1,1,false],[.99,2,true],[3,2,false],[4,0,false]] as const){
    assert.equal(contains(x,z,plan),expected)
    assert.equal(contains(x,z,floor,2),expected)
  }
  assert.equal(projectedY(floor[0],floor[1],-1,2),10)
  assert.equal(projectedY(floor[0],floor[1],2,2),12)
  assert.equal(projectedY(floor[0],floor[1],5,2),14)
})
