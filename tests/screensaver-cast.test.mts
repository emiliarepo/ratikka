import assert from 'node:assert/strict'
import test from 'node:test'
import {choose,dusk,moment,score,type Candidate,type Told} from '../web/screensaver/ride/cast.js'
import {sight,stretch,type Step} from '../web/screensaver/ride/sights.js'

const car=(line:string,more:Partial<Candidate>={}):Candidate=>({id:line,line,vehicle:'tram',start:0,seconds:90,beauty:.8,place:line,...more})

test('beauty decides, and the line or the place just seen comes back last',()=>{
  const past:Told[]=[{line:'12',vehicle:'tram',place:'Nihti'}]
  assert.ok(score(car('4',{beauty:.9}),[])>score(car('4',{beauty:.5}),[])*2)
  assert.ok(score(car('12'),past)<score(car('4'),past)*.2)
  assert.ok(score(car('13',{place:'Nihti'}),past)<score(car('4'),past)*.3)
  assert.equal(choose([],[],()=>.5),undefined)
})
test('an evening of it visits many lines and kinds',()=>{
  const all=['1','2','3','4','6','7','12','13'].map(line=>car(line)),told:Told[]=[]
  all.push(car('5',{vehicle:'old tram'}),car('P',{vehicle:'train'}),car('K',{vehicle:'train'}),car('M1',{vehicle:'metro'}))
  let n=.37
  for(let i=0;i<40;i++){
    n=(n*9301+.49297)%1
    const c=choose(all,told,()=>n)
    assert.ok(c)
    assert.notEqual(c.line,told.at(-1)?.line)
    told.push(c)
  }
  assert.ok(new Set(told.map(t=>t.line)).size>=8)
  assert.ok(new Set(told.map(t=>t.vehicle)).size>=3)
})
test('the player’s light stays, unless nothing runs',()=>{
  const now=2*86400+3*3600
  assert.equal(moment(now,'summer',false,()=>.9),now)
  const other=moment(now,'winter',true,()=>.5)
  assert.equal(Math.floor(other/86400),2)
  assert.ok(other%86400>8*3600&&other%86400<24*3600)
})
test('a ride just before sunset waits for it, and other hours stay',()=>{
  const height=(hour:number)=>(18-hour)*.12
  assert.ok(dusk(17.8*3600,height)/3600>18.1)
  for(const hour of [12,16,18.05,20])assert.equal(dusk(hour*3600,height),hour*3600)
})
test('the Senate Square is a sight, and a junction in Pasila is not',()=>{
  assert.equal(sight(227,95).place,'Senate Square')
  assert.ok(sight(227,95).beauty>.95)
  assert.equal(sight(-957,-3028).beauty,0)
})
test('a ride begins shortly before its sight, on the move, and ends with it',()=>{
  const way:Step[]=[]
  // It stands from 70 to 90 seconds. The sight lasts from 100 to 190.
  for(let t=0,s=0;t<=300;t+=5){way.push({t,s,beauty:t>=100&&t<=190?.9:.1,place:'Square'});s+=t>=70&&t<90?0:40}
  const got=stretch(way)
  assert.ok(got)
  assert.ok(got.start>=85&&got.start<=95,String(got.start))
  assert.equal(got.start+got.seconds,190)
  assert.equal(got.place,'Square')
  assert.equal(stretch(way.map(p=>({...p,beauty:.2}))),undefined)
})
