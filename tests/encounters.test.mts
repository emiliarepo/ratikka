import test from 'node:test'
import assert from 'node:assert/strict'
import {LIMIT,crowded,families,judge,judgeInspectors,judgeMetro,performers,rare,unclaimed,type Verdict} from '../qa/encounters.mjs'

const fine:Verdict={id:'somebody',week:140,when:'10–20',blocked:0,by:'waiting passengers',faults:[]}
const wrong=(all:readonly Verdict[])=>all.flatMap(v=>judge(v).map(f=>v.id+': '+f))

test('every file with performers belongs to a family that the check knows',()=>{
  const files=performers()
  assert.ok(files.length>60)
  assert.deepEqual(unclaimed(files),[])
  assert.deepEqual(unclaimed([...files,'src/life/encounters/jugglers.ts']),['src/life/encounters/jugglers.ts'])
  for(const name of Object.keys(families)){
    const {[name]:gone,...others}=families
    assert.ok(unclaimed(files,others).length,name+' has no files')
  }
})

test('a performer that nobody can meet fails, and one that is rare on purpose does not',()=>{
  assert.deepEqual(judge(fine),[])
  assert.match(judge({...fine,week:0}).join(),/never comes/)
  assert.match(judge({...fine,week:6}).join(),/only 6 half-hours/)
  assert.deepEqual(judge({...fine,week:6,id:Object.keys(rare)[0]}),[])
  assert.deepEqual(judge({...fine,blocked:LIMIT}),[])
  assert.match(judge({...fine,blocked:.55}).join(),/55% of the looks are blocked by waiting passengers/)
  assert.deepEqual(judge({...fine,faults:['on a track']}),['on a track'])
})

test('two scenes in one place are found',()=>{
  const at=(id:string,x:number):Verdict=>({...fine,id,spots:[{x,y:2,z:0}]})
  assert.deepEqual(crowded([at('one',0),at('two',.5),at('three',4)]),['one and two'])
})

test('every act of the Metro comes in some week, and is drawn at every quality level',()=>{
  const all=judgeMetro()
  assert.ok(all.length>90)
  assert.deepEqual(wrong(all),[])
})

test('ticket inspectors reach every seat of every train and tram',()=>{
  const all=judgeInspectors()
  assert.ok(all.length>=8)
  assert.deepEqual(wrong(all),[])
})
