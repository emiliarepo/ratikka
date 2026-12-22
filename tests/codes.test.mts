import test from 'node:test'
import assert from 'node:assert/strict'
import {keySequence} from '../web/ui/codes.js'

test('only contiguous letters count, including deliberate double letters',()=>{
  let enabled=false
  const {press,reset}=keySequence({furrymode:()=>{enabled=!enabled}})
  const type=(text:string)=>[...text].map(press)
  for(const extra of ['a','Escape','Backspace','Shift','1','ArrowUp',' ']){
    type('fur')
    assert.equal(press(extra),false)
    type('rymode')
    assert.equal(enabled,false)
  }
  type('furry')
  reset()
  type('mode')
  assert.equal(enabled,false)
  assert.deepEqual(type('furrymode'),[false,true,true,true,true,true,true,true,true])
  assert.equal(enabled,true)
  type('FURRYMODE')
  assert.equal(enabled,false)
})

test('the matcher restarts on a shared prefix without consuming unrelated keys',()=>{
  const results:number[]=[]
  const {press}=keySequence({paws:()=>results.push(1),paint:()=>results.push(2),idle:()=>results.push(3)})
  const type=(text:string)=>[...text].map(press)
  assert.deepEqual(type('pax'),[false,true,false])
  type('papawspapaintpaidle')
  assert.deepEqual(results,[1,2,3])
  assert.throws(()=>keySequence({bad_word:()=>{}}))
})

test('a word leaves its first keys to driving and to the ticket',()=>{
  const seen:string[]=[]
  const {press}=keySequence({sauna:()=>seen.push('sauna'),lokki:()=>seen.push('lokki'),curling:()=>seen.push('curling')})
  const type=(text:string)=>[...text].map(press)
  assert.deepEqual(type('sa'),[false,false])
  assert.deepEqual(type('sasa'),[false,false,false,false])
  assert.deepEqual(type('una'),[true,true,true])
  assert.deepEqual(type('lokki'),[false,false,true,true,true])
  assert.deepEqual(type('curling'),[false,true,true,true,true,true,true])
  assert.deepEqual(seen,['sauna','lokki','curling'])
})
