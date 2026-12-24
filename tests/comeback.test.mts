import test from 'node:test'
import assert from 'node:assert/strict'
import {createComeback} from '../web/core/comeback.js'

function shelf(){
  const kept=new Map<string,string>()
  return {getItem:(k:string)=>kept.get(k)??null,setItem:(k:string,v:string)=>{kept.set(k,v)}}
}

test('a page that lost its graphics goes on where it was, once',()=>{
  const store=shelf()
  assert.equal(createComeback(store).leave('journey'),true)
  const next=createComeback(store)
  assert.equal(next.arrive(),'journey')
  assert.equal(next.arrive(),undefined)
  assert.equal(createComeback(shelf()).arrive(),undefined)
})

test('it does not start again by itself twice within a minute',()=>{
  let time=5e6
  const store=shelf(),page=()=>createComeback(store,()=>time)
  assert.equal(page().leave('paused'),true)
  page().arrive()
  time+=59_000
  assert.equal(page().leave('paused'),false)
  time+=2_000
  assert.equal(page().leave('paused'),true)
})

test('a tab that loses its graphics again changes them and does not wait',()=>{
  let time=5e6,asked=0
  const store=shelf(),page=()=>createComeback(store,()=>time)
  const change=()=>++asked===1
  assert.equal(page().leave('journey',change),true)
  assert.equal(asked,0,'once is no reason')
  page().arrive()
  time+=5_000
  assert.equal(page().leave('journey',change),true)
  assert.equal(page().arrive(),'journey')
  time+=5_000
  assert.equal(page().leave('journey',change),false,'nothing is left to change')
})

test('without storage the player is asked instead',()=>{
  assert.equal(createComeback(undefined).leave('journey'),false)
  assert.equal(createComeback({getItem:()=>null,setItem(){throw Error('full')}}).leave('journey'),false)
  assert.equal(createComeback({getItem:()=>'{',setItem(){}}).arrive(),undefined)
})
