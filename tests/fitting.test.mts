import test from 'node:test'
import assert from 'node:assert/strict'
import {createFitting} from '../web/render/fitting.js'

function screen(){
  let size='390x844',used=size
  const inner=createFitting(()=>size,()=>size===used)
  const settle={moved:inner.moved,ready(now:number){
    const due=inner.ready(now)
    if(due)used=size
    return due
  }}
  return {settle,to(next:string,now:number){size=next;settle.moved(now)}}
}

test('a moving address bar gives one new size, once it rests',()=>{
  const {settle,to}=screen()
  let made=0
  for(let t=0;t<800;t+=16){
    if(t<320)to('390x'+(844-t/4),t)
    if(settle.ready(t)){
      made++
      assert.ok(t>=304+150,'not while it moves')
    }
  }
  assert.equal(made,1)
})

test('a bar that comes back to where it was gives none',()=>{
  const {settle,to}=screen()
  to('390x800',0)
  assert.equal(settle.ready(50),false)
  to('390x844',100)
  for(let t=100;t<600;t+=16)assert.equal(settle.ready(t),false)
})

test('each turn of the phone counts',()=>{
  const {settle,to}=screen()
  to('844x390',0)
  assert.equal(settle.ready(149),false)
  assert.equal(settle.ready(150),true)
  assert.equal(settle.ready(166),false)
  to('390x844',1000)
  assert.equal(settle.ready(1150),true)
})
