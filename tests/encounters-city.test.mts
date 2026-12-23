import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {crowded,judge,judgeLawns,judgeSketches,judgeStaged,judgeStops,openWorld,rare,type Verdict,type World} from '../qa/encounters.mjs'

// Those who perform in the streets. encounters-ride.test has the rest, so that both run at once.
// Another city folder can stand in for web/city, such as a new build. City checks fail
// when a test here is skipped.
const folder=process.env.RATIKKA_CITY??'web/city',city=existsSync(folder+'/paths.rc')
const all:Verdict[]=[]
let world:World|undefined
const parts:[string,number,(world:World)=>readonly Verdict[]|Promise<readonly Verdict[]>][]=[
  ['at the stops',90,judgeStops],
  ['of the staged scenes and winter lights',30,judgeStaged],
  ['on the lawns',20,judgeLawns],
  ['of the short scenes',10,judgeSketches]
]
for(const [name,least,run] of parts)test('a player can meet everybody '+name,{skip:!city},async t=>{
  const rows=await run(world??=openWorld(folder))
  all.push(...rows)
  assert.ok(rows.length>=least,`only ${rows.length}`)
  assert.deepEqual(rows.flatMap(v=>judge(v).map(f=>v.id+': '+f)),[])
  t.diagnostic(JSON.stringify({performers:rows.length,rarest:rows.reduce((a,b)=>b.week<a.week?b:a).id}))
})
test('no two scenes stand in each other, and every reason for a rare one is still needed',{skip:!city},()=>{
  assert.deepEqual(crowded(all),[])
  assert.deepEqual(Object.keys(rare).filter(id=>!all.some(v=>v.id===id)),[])
})
