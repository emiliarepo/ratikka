import test from 'node:test'
import assert from 'node:assert/strict'
import {altered,homeOf,tuckAway} from '../web/core/tuck.js'

const record=()=>({way:'w1',axis:[1.25,-3],rim:[[1.001,2.5,-3,1],[0,.1,1e-7,0]],
  faces:[[7,'a',[1.25,2,3.333,4,5,6,7,8,9]],[12,'b',[-0,2,3]],[7,'a',[]]],mixed:[1,null,[true,{x:1}],'b'],
  far:[25496789.123,6672345.25],deep:[[[1,2],[3,4]],[[5,6,7]]],third:[1/3,Math.PI],none:null as null|number[],empty:[]})

test('lists that were put away come back with exactly the same values',()=>{
  const rows=[record(),{...record(),rim:[[9,8]]}],before=rows.map(r=>({...r}))
  tuckAway(rows,Object.keys(rows[0]))
  assert.deepEqual(rows.map(r=>({...r})),before)
  assert(Object.is((rows[0].faces[1][2] as number[])[0],-0),'the sign of zero stays')
  assert.equal(JSON.stringify(rows),JSON.stringify(before))
})

test('a list stays the same one while it is held, and can be replaced',()=>{
  const row=record()
  tuckAway([row],['rim','none'])
  const held=row.rim
  assert.equal(row.rim,held)
  assert.equal(homeOf(row.rim),homeOf(held))
  assert.notEqual(homeOf(held),held)
  assert.equal(row.none,null)
  row.rim=[[1]]
  assert.deepEqual(row.rim,[[1]])
  tuckAway([row],['rim'])
  tuckAway([row],['rim'])
  assert.deepEqual(row.rim,[[1]])
})

test('an altered copy shares the lists that were put away',()=>{
  const row=record()
  tuckAway([row],['rim'])
  const copy=altered(row,{way:'w2'})
  assert.equal(copy.way,'w2')
  assert.equal(row.way,'w1')
  assert.equal(homeOf(copy.rim),homeOf(row.rim))
  assert.deepEqual(copy.faces,row.faces)
})

test('numbers of every size come back exactly',()=>{
  const far=2**31-1,rows=[[far,-far-1,0],[-far-1,far,-1],[0,0,1],[127,-128,64],[-64,63,far]]
  const record={rows,flat:[far,-far-1,5],fine:[[.0001,-214748.3648],[214748.3647,0]],mixed:[[1,2],'a',[3]]}
  const before=structuredClone(record)
  tuckAway([record],['rows','flat','fine','mixed'])
  assert.deepEqual(record,before)
})

test('lists that are put away in two turns come back from both',()=>{
  const row=record(),before={...row}
  tuckAway([row],['rim','axis'])
  tuckAway([row],['faces','rim','deep'])
  assert.deepEqual({...row},before)
  // What takes the place of a list can be put away as well.
  row.rim=[[5,6,7]]
  tuckAway([row],['rim'])
  assert.deepEqual(row.rim,[[5,6,7]])
  assert.deepEqual(row.axis,before.axis)
  assert.deepEqual(altered(row,{way:'w3'}).rim,[[5,6,7]])
})
