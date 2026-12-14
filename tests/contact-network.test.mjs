import test from 'node:test'
import assert from 'node:assert/strict'
import {MeshBasicMaterial} from 'three'
import {networkWires} from '../web/contact/index.js'

test('all compiled directions can support a span, including new lines and chained joins',()=>{
  const geometry=[]
  const routes={}
  const shared={}
  for(const [key,y] of [['1T-0',2],['5T-0',3],['7-0',4],['8-0',5]]){
    routes[key]={points:Array(26),length:25,step:1,pose:x=>({x,y,z:0,tx:1,tz:0})}
    shared[key]=[]
  }
  shared['5T-0']=[[5,15,'1T-0',20,10]]
  shared['7-0']=[[5,20,'5T-0',5,20]]
  const material=new MeshBasicMaterial()
  const at=networkWires(routes,{shared},m=>geometry.push(m.geometry),null,material)
  assert.deepEqual(at('7-0',10),at('1T-0',15))
  assert.deepEqual(at('5T-0',7.5),at('1T-0',17.5))
  assert.equal(at('8-0',12)[1],10.5)
  assert.equal(geometry.length,4)
  geometry.forEach(g=>g.dispose())
  material.dispose()
})
