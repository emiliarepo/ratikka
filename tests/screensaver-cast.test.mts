import assert from 'node:assert/strict'
import test from 'node:test'
import {choose,moment,score,type Candidate,type Told} from '../web/screensaver/ride/cast.js'

const car=(line:string,more:Partial<Candidate>={}):Candidate=>({id:line,line,vehicle:'tram',left:900,bridge:Infinity,centre:1500,open:1,...more})

test('a vehicle near its last stop is not filmed',()=>{
  assert.equal(score(car('12',{left:60}),[]),0)
  assert.equal(choose([car('12',{left:60})],[],()=>.5),undefined)
})
test('the line just seen comes back last, and a bridge ahead attracts',()=>{
  const past:Told[]=[{line:'12',vehicle:'tram'}]
  assert.ok(score(car('12'),past)<score(car('4'),past)*.2)
  assert.ok(score(car('12',{bridge:30}),[])>score(car('12'),[])*1.5)
})
test('an evening of it visits many lines and kinds',()=>{
  const all=['1','2','3','4','6','7','12','13'].map(line=>car(line)),told:Told[]=[]
  all.push(car('5',{vehicle:'old tram'}),car('P',{vehicle:'train',centre:9000}),car('K',{vehicle:'train'}),car('M1',{vehicle:'metro'}))
  let n=.37
  for(let i=0;i<40;i++){
    n=(n*9301+.49297)%1
    const c=choose(all,told,()=>n)
    assert.ok(c)
    assert.notEqual(c.line,told.at(-1)?.line)
    told.push({line:c.line,vehicle:c.vehicle})
  }
  assert.ok(new Set(told.map(t=>t.line)).size>=8)
  assert.ok(new Set(told.map(t=>t.vehicle)).size>=3)
})
test('the hour stays the player’s own, except now and then and when nothing runs',()=>{
  const now={time:2*86400+14*3600,weather:'clouds'} as const
  assert.equal(moment(now,'summer',false,0,()=>.9),now)
  assert.equal(moment(now,'summer',false,5,()=>.1),now)
  const other=moment(now,'winter',true,0,()=>.5)
  assert.equal(Math.floor(other.time/86400),2)
  assert.ok(other.time%86400>8*3600&&other.time%86400<24*3600)
  for(let i=0;i<20;i++)assert.notEqual(moment(now,'summer',true,0,()=>i/20).weather,'snow')
})
