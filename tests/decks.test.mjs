import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {gzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'

const cli=fileURLToPath(new URL('../qa/decks.mjs',import.meta.url))
function audit(t,cells,cm=0,spans=true,spanLength=4){
  const web=mkdtempSync(join(tmpdir(),'ratikka-decks-'))
  t.after(()=>rmSync(web,{recursive:true,force:true}))
  mkdirSync(join(web,'bridges'))
  mkdirSync(join(web,'city','tiles'),{recursive:true})
  const put=(name,data)=>writeFileSync(join(web,name),data)
  const pack=(name,data)=>put(name,gzipSync(JSON.stringify(data)))
  put('package.json','{"type":"module"}')
  put('bridges/frame.js','export const frame=(_,s)=>(r,y)=>[s-2,y,r]')
  put('bridges/profile.js',`export const length=()=>${spanLength}; export const profile=()=>({strips:[{a:1,b:2,low:1,high:1,kind:'walk'}]})`)
  put('bridges/fit.js','export const fitBridges=bridges=>bridges')
  put('city/city.json',JSON.stringify({tileSize:4,cells}))
  pack('city/paths.rc',{bridges:spans?[{name:'fixture'}]:[],routes:{}})
  const heights=Buffer.alloc(50)
  for(let i=0;i<25;i++)heights.writeInt16LE(cm,i*2)
  for(const key of cells)pack('city/tiles/'+key+'.rc',{h:heights.toString('base64')})
  const p=spawnSync(process.execPath,[cli,web,'--json','--strict'],{encoding:'utf8'})
  assert.equal(p.stderr,'')
  return {status:p.status,rows:JSON.parse(p.stdout)}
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
  assert.ok(rows[1].h.every(s=>s.samples===0&&s.clashes===0&&s.missing>0&&s.peak===null&&s.firstMissing.lane==='walk'))
})
test('higher terrain is a genuine clash; an empty selection is not a pass',t=>{
  const result=audit(t,['-1_0','0_0'],120)
  assert.equal(result.status,1)
  assert.ok(result.rows.every(r=>r.h.every(s=>s.clashes===s.samples&&s.peak>0)))
  assert.equal(audit(t,[],0,false).status,1)
})
test('missing interior ground is reported but does not fail aligned landings',t=>{
  const result=audit(t,Array.from({length:8},(_,i)=>i-1).filter(i=>i!==2).map(i=>i+'_0'),0,true,28)
  assert.equal(result.status,0)
  assert.ok(result.rows.some(r=>r.h.some(s=>s.missing>0)))
  assert.ok(result.rows.every(r=>r.h.every(s=>s.missingAtLanding===0)))
})
