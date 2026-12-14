import test from 'node:test'
import assert from 'node:assert/strict'
import {matches,playableLines,reverse,atPlatform} from '../web/linjat/model.js'

const directions=[
  {line:'A',key:'coast',ride:false,stops:[{code:'H1'}]},
  {line:'A',key:'town',ride:true,stops:[{code:'H2'}]},
  {line:'B',key:'inner',ride:true,stops:[{code:'H1'},{code:'H1'}]},
  {line:'B',key:'outer',ride:true,stops:[{code:'H3'}]},
  {line:'C',key:'branch',ride:false,stops:[{code:'H1'}]}
]

test('playable shortcuts follow available services, including a one-way route',()=>{
  assert.deepEqual(playableLines(directions),['A','B'])
  assert.deepEqual(playableLines(directions.slice(4)),[])
})
test('swap uses the same service with opaque keys and never enters a map-only direction',()=>{
  assert.equal(reverse(directions,directions[1]),undefined)
  assert.equal(reverse(directions,directions[2]).key,'outer')
  assert.equal(reverse(directions,directions[3]).key,'inner')
})
test('shared platform includes each matching direction once and excludes adjacent platforms',()=>{
  assert.deepEqual(atPlatform(directions,'H1').map(d=>d.key),['coast','inner','branch'])
  assert.deepEqual(atPlatform(directions,null),[])
})

test('line search handles exact numbers, stop codes and Swedish place names',()=>{
  const d={line:'13',destination:'Länsi-Pasila',stops:[{code:'H0870',name:'Nihti',name_sv:'Knekten'}]}
  for(const query of ['#13','13','Pasila','lansi','KNEKTEN','nihti 13','H0870','0870'])assert.ok(matches(d,query),query)
  for(const query of ['1','3','11','Nihti 1','Katajanokka'])assert.ok(!matches(d,query),query)
})
