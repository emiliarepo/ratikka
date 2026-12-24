import assert from 'node:assert/strict'
import {existsSync,statSync} from 'node:fs'
import {test} from 'node:test'
import {arrange,hanging,posters,SHOWN,strong} from '../web/town/adverts/choice.js'

const stations=['1000101','1000102','1000103','1000104','1000109'],now=Date.UTC(2026,11,24)

test('every poster has a small picture',()=>{
  for(const name of posters){
    const file=new URL('../web/adverts/'+name+'.webp',import.meta.url)
    assert.ok(existsSync(file),name)
    assert.ok(statSync(file).size<60_000,name)
  }
})

test('a station keeps its posters for a campaign, and no poster hangs everywhere',()=>{
  for(let week=0;week<60;week++){
    const time=now+week*7*86400e3,shown=stations.map(id=>hanging(id,time))
    for(const names of shown)assert.equal(new Set(names).size,Math.min(SHOWN,posters.length-1))
    for(const name of posters)assert.ok(!shown.every(names=>names.includes(name)),name)
  }
  assert.deepEqual(hanging('1000102',now),hanging('1000102',now+3600e3))
  assert.notDeepEqual(hanging('1000102',now),hanging('1000102',now+15*86400e3))
})

test('a place in the light of lamps never gets a poster on white paper',()=>{
  for(let week=0;week<60;week++){
    const shown=hanging('2',now+week*7*86400e3,strong)
    assert.equal(new Set(shown).size,SHOWN)
    for(const name of shown)assert.ok(strong.includes(name),name)
  }
  for(const name of ['penkkivirasto','lapanen','ehdot','piip','nelio','aanetta'] as const)assert.ok(!strong.includes(name),name)
})

test('neighbours differ, and copies hang as far apart as they can',()=>{
  const row=Array.from({length:30},(_,i)=>[i*2,0,0] as const),chosen=arrange(row,6)
  for(const [i,a] of chosen.entries())for(const b of chosen.slice(i+1,i+6))assert.notEqual(a,b)
  assert.deepEqual(chosen,arrange(row,6))
})
