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
  assert.equal(next.arrive().to,'journey')
  assert.equal(next.arrive().to,undefined)
  assert.equal(createComeback(shelf()).arrive().to,undefined)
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
  assert.equal(page().arrive().to,'journey')
  time+=5_000
  assert.equal(page().leave('journey',change),false,'nothing is left to change')
})

test('without storage the player is asked instead',()=>{
  assert.equal(createComeback(undefined).leave('journey'),false)
  assert.equal(createComeback({getItem:()=>null,setItem(){throw Error('full')}}).leave('journey'),false)
  assert.equal(createComeback({getItem:()=>'{',setItem(){}}).arrive().to,undefined)
})

test('a journey that was still being prepared is started again, once',()=>{
  const store=shelf(),trip={mode:'ride',key:'12-0',index:3}
  assert.equal(createComeback(store).leave('start',undefined,trip),true)
  assert.deepEqual(createComeback(store).arrive(),{to:'start',start:trip})
  assert.deepEqual(createComeback(store).arrive(),{to:undefined,start:undefined})
})

test('a page the player comes back to starts again however often, and does not count as lost graphics',()=>{
  let time=5e6
  const store=shelf(),page=()=>createComeback(store,()=>time)
  for(let i=0;i<3;i++){
    page().note('paused')
    assert.equal(page().arrive().to,'paused')
    assert.equal(page().arrive().to,undefined)
    time+=1000
  }
  assert.equal(page().leave('journey'),true,'nothing was lost before')
  page().arrive()
  page().note('start',{key:'12-0'})
  assert.deepEqual(page().arrive(),{to:'start',start:{key:'12-0'}})
  assert.equal(page().leave('journey'),false,'the last loss is still remembered')
})
