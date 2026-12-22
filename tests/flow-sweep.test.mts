import assert from 'node:assert/strict'
import {test} from 'node:test'
import {reversedCall,label,LoopWatch,matrix,parseCase,shard,trace} from '../qa/flow_sweep.mjs'

test('replay labels preserve service day, after-midnight seconds and live boarding',()=>{
  const id='9-1,5,25:07:03,6,9,mid'
  assert.equal(label(parseCase(id)),id)
  const live='5-0,0,11:13:00,0,4,board'
  assert.equal(label(parseCase(live)),live)
  assert.equal(label(parseCase('5T-0,5,07:30,0,1')),'5T-0,5,07:30:00,0,1')
  for(const bad of ['9,7,10:00,0,1','9,0,10:61,0,1','9,0,10:00,2,2','9,0,10:00,2,3,x'])
    assert.throws(()=>parseCase(bad))
})

test('shards are disjoint, complete and reproducible',()=>{
  const all=Array.from({length:17},(_,i)=>i)
  const parts=[1,2,3].map(i=>shard(all,i+'/3'))
  assert.deepEqual(parts.flat().sort((a,b)=>a-b),all)
  assert.deepEqual(parts[1],[1,4,7,10,13,16])
  for(const bad of ['0/2','1','2/1','x/2'])assert.throws(()=>shard(all,bad))
})

test('rail leaders and road IDs remain distinct, including route-only endpoints',()=>{
  const links=new Map<string|number,string|number>([['duty','leader'],['leader',12],[12,14],[14,'9-1']])
  assert.deepEqual(trace('duty',links),{chain:['duty','leader',12,14,'9-1'],repeat:undefined})
  links.set(14,12)
  assert.deepEqual(trace('duty',links),{chain:['duty','leader',12,14],repeat:12})
})

test('cycle must persist despite changes of observation order and feeder queues',()=>{
  const watch=new LoopWatch()
  const roads=[{id:1,blockedBy:2,wait:70},{id:2,blockedBy:3,wait:60},{id:3,blockedBy:2,wait:60}]
  assert.equal(watch.sample(roads,0),undefined)
  assert.equal(watch.sample(roads.slice(0,2),44),undefined)
  assert.equal(watch.sample(roads,45),undefined)
  assert.equal(watch.sample(roads,89),undefined)
  assert.deepEqual(watch.sample(roads.slice(1).reverse(),90),{cycle:[3,2],since:45,clock:90})
})

test('moving head resets a loop even when both blocker IDs persist',()=>{
  const watch=new LoopWatch()
  const roads=[{id:1,blockedBy:2,wait:60},{id:2,blockedBy:1,wait:60}]
  watch.sample(roads,0)
  watch.sample([{...roads[0],wait:0},roads[1]],44)
  assert.equal(watch.sample(roads,45),undefined)
})

test('actual service hours produce both directions, through trips and live boarding',()=>{
  const stops=Array.from({length:8},(_,i)=>({code:String(i)}))
  const route={line:'X',serviceCount:8,stops}
  const day=Array.from({length:12},(_,i)=>({
    depart:stops.map((_,j)=>(i+6)*3600+15+j*70),previousId:i?'prior':undefined
  }))
  const world={
    routes:{'X-0':route,'X-1':route},
    table:{runs:{'X-0':[day],'X-1':[day]},platforms:new Map([['6',[1,2,3]]])}
  }
  const all=matrix(world,true,false)
  assert.deepEqual(all.map(label),matrix(world,true,false).map(label))
  assert.equal(matrix(world,false,true).length,2)
  for(const key of Object.keys(world.routes)){
    const cases=all.filter(c=>c.key===key)
    assert.equal(new Set(cases.map(c=>Math.floor(c.seconds/3600))).size,12)
    assert.ok(cases.some(c=>c.mid))
    assert.ok(cases.some(c=>c.index===0&&c.last===7))
    assert.ok(cases.some(c=>c.index>0&&c.last>=6&&!c.mid))
    for(const c of cases){
      assert.deepEqual(parseCase(label(c)),c)
      assert.ok(day.some(run=>run.depart[c.index]===c.seconds))
    }
  }
})

test('the last arrival can reopen with its paired reverse departure code only',()=>{
  const run={reverses:true,next:{uid:'east'}}
  assert.equal(reversedCall(run,'east',true,0),true)
  assert.equal(reversedCall(run,'west',true,0),false)
  assert.equal(reversedCall(run,'east',false,0),false)
  assert.equal(reversedCall(run,'east',true,1),false)
  assert.equal(reversedCall({...run,reverses:false},'east',true,0),false)
  assert.equal(reversedCall({reverses:true},undefined,true,0),false)
})
