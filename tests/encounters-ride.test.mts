import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,realpathSync} from 'node:fs'
import {dirname} from 'node:path'
import {judge,judgeAnimals,judgeAntics,judgeInspectors,judgeMetro,judgeWinter,openWorld,type Verdict,type World} from '../qa/encounters.mjs'
import {openHalls} from '../qa/encounter_halls.mjs'

// Those in vehicles, in the Metro, on the ice and in the parks.
// Another city folder can stand in for web/city, such as a new build. The halls need a release.
// City checks have both, and fail when a test here is skipped.
const folder=process.env.RATIKKA_CITY??'web/city',city=existsSync(folder+'/paths.rc')
const halls=city&&existsSync(dirname(realpathSync(folder))+'/release.json')
let world:World|undefined
const parts:[string,number,(world:World)=>readonly Verdict[]|Promise<readonly Verdict[]>,boolean][]=[
  ['of the ticket inspectors',12,judgeInspectors,city],
  ['of the typed words',3,judgeAntics,city],
  ['of winter',8,judgeWinter,city],
  ['of the animals',10,judgeAnimals,city],
  ['of the Metro',95,async()=>{const {stations,free}=await openHalls(folder);return judgeMetro(stations,free)},halls]
]
for(const [name,least,run,ready] of parts)test('a player can meet everybody '+name,{skip:!ready},async t=>{
  const rows=await run(world??=openWorld(folder))
  assert.ok(rows.length>=least,`only ${rows.length}`)
  assert.deepEqual(rows.flatMap(v=>judge(v).map(f=>v.id+': '+f)),[])
  t.diagnostic(JSON.stringify({performers:rows.length,rarest:rows.reduce((a,b)=>b.week<a.week?b:a).id}))
})
