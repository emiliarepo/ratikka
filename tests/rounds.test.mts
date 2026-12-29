import test from 'node:test'
import assert from 'node:assert/strict'
import {Rounds,needsWipers} from '../web/core/rounds.js'

/** Every time from `from` to `to` at `hz` pictures a second, with the seconds since the last round began. */
function wipe(rounds:Rounds,on:boolean,from:number,to:number,hz:number){
  const seen:number[]=[]
  for(let i=Math.round(from*hz)+1;i<=Math.round(to*hz);i++)seen.push(rounds.step(on,1.6,i/hz))
  return seen
}

test('a wiper starts from rest when it is switched on, and ends its round when it is switched off',()=>{
  for(const hz of [15,60]){
    const rounds=new Rounds()
    assert.equal(rounds.step(false,1.6,0),Infinity)
    assert.ok(wipe(rounds,false,0,2,hz).every(since=>since===Infinity))
    assert.equal(wipe(rounds,true,2,2+1/hz,hz)[0],0,'the first round begins with the switch')
    const going=wipe(rounds,true,2+1/hz,5,hz)
    assert.ok(Math.max(...going)<1.6&&going.every((since,i)=>!i||since>going[i-1]||since<1/hz+1e-9))
    assert.equal(rounds.count,2)
    const last=rounds.since,off=wipe(rounds,false,5,9,hz)
    assert.ok(off.every((since,i)=>Math.abs(since-last-(i+1)/hz)<1e-9),'no new round after the switch')
    assert.equal(rounds.count,2)
    assert.equal(wipe(rounds,true,9,9+1/hz,hz)[0],0)
    assert.ok(Math.abs(rounds.gap-last-4-1/hz)<1e-9,'the glass was wet for this long')
  }
})

test('a vehicle that comes into view in the rain has wiped for a while',()=>{
  const rounds=new Rounds()
  assert.ok(needsWipers('rain')&&needsWipers('snow')&&!needsWipers('clear')&&!needsWipers())
  assert.ok(Math.abs(rounds.step(true,1.6,100)-100%1.6)<1e-9)
  assert.equal(rounds.gap,1.6)
})
