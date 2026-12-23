import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {hertsiFormationDraftContract as study} from '../web/stations/metro/hertsi/formation-draft.js'

const plan='qa/fixtures/hertsi-formation-v1.json'
const digest=(x:ArrayBufferView)=>createHash('sha256')
  .update(Buffer.from(x.buffer,x.byteOffset,x.byteLength)).digest('hex')
const pinned=[
  ['csg','435ca15ec3de15e0523b84e8c24df378fd70d7e05b29bb5e514bb337d7d1fb3d'],
  ['dry','7c353c9600302c9fd11a52655ac7f425a7b985c5c128acf3ae3a49fe618de77d'],
  ['connector','a7117e77d1533843acbc8d238d22c2518ce4a7516c94b74dddd7db8704693ef7'],
  ['slit','3d1a97a4e2da6271f62f0a5903d3b0111280a32f224d25f63dcefa79521e0bb0'],
] as const

test('formation data preserves all four independent source payloads, not a local preflight or runtime hook',()=>{
  assert.equal(study.kind,'detached-render-only')
  for(const [name,sha] of pinned)
    assert.equal(digest(readFileSync('src/stations/metro/hertsi/formation-data/'+name+'.ts')),sha,name)
  const config=JSON.parse(readFileSync(plan,'utf8'))
  assert.deepEqual(Object.keys(config.owners),['b740114','b743328','b743764'])
  assert.equal(config.retainedLips.length,8)
  assert.equal(config.archive,study.sourceArchive)
})
