import assert from 'node:assert/strict'
import {test} from 'node:test'
import {buildForChoice,buildOnTitle,buildReadyMade,forLine,listed,listFor,type ReadyMade} from '../web/render/ready-made.js'

const order=(module:number):ReadyMade['orders'][number]['order']=>({layout:'auto',vertex:{module,entryPoint:'main'}})
const list:ReadyMade={texts:['a','b','c'],orders:[{order:order(0),lines:['6']},{order:order(1),lines:['12','6','4']},{order:order(2),lines:['12','4']}]}
const texts=(line:string)=>forLine(list,line).map(({vertex})=>list.texts[vertex.module])

test('what all lines need comes first, and single other lines stay out',()=>{
  assert.deepEqual(texts('6'),['b','a'])
  assert.deepEqual(texts('12'),['b','c'])
  // Nobody recorded this one.
  assert.deepEqual(texts('9'),['b','c'])
})

test('a ride takes the list of its season, and a page without lists none',()=>{
  assert.equal(listFor('12','winter'),'winter')
  assert.equal(listFor('4T','spring'),'summer')
  assert.equal(listFor('P','winter'),'train')
  const page=(content?:string)=>({querySelector:()=>content===undefined?null:{content}}) as unknown as Document
  assert.equal(listed('winter',page('../app/shaders-winter-1.json ../app/shaders-train-2.json')),'../app/shaders-winter-1.json')
  assert.equal(listed('summer',page('../app/shaders-winter-1.json')),undefined)
  assert.equal(listed('summer',page()),undefined)
})

test('the page gives few orders at a time, goes on after a refusal and stops when it is told',async()=>{
  let running=0,asked=0,on=true
  const device={createShaderModule:({code}:{code:string})=>code,createRenderPipelineAsync:async()=>{
    assert.ok(++running<=2)
    await Promise.resolve()
    running--
    if(++asked===1)throw Error('refused')
  }} as unknown as GPUDevice
  const orders=[0,1,2].map(order)
  assert.equal(await buildReadyMade(device,list.texts,orders,()=>on),2)
  assert.equal(asked,3)
  on=false
  assert.equal(await buildReadyMade(device,list.texts,orders,()=>on),0)
  assert.equal(asked,3)
})

test('the journey does not ask again for what the title has built',async()=>{
  const asked:string[]=[],globals=globalThis as unknown as {document?:unknown;fetch:unknown},before=globals.fetch
  const device=(name:string)=>({destroy(){asked.push('gone')},createShaderModule:({code}:{code:string})=>code,
    createRenderPipelineAsync:({vertex}:{vertex:{module:string}})=>{asked.push(name+vertex.module);return Promise.resolve()}}) as unknown as GPUDevice
  globals.document={querySelector:()=>({content:'app/shaders-winter-1.json'})}
  globals.fetch=async()=>({ok:true,json:async()=>structuredClone(list)})
  try{
    await buildOnTitle(async()=>({device:device('title ')}),'winter')
    assert.deepEqual(asked,['title b','title c','gone'])
    assert.equal(await buildForChoice(device('ride '),()=>'6','winter',()=>true),1)
    assert.deepEqual(asked.slice(3),['ride a'])
  }finally{
    globals.fetch=before
    delete globals.document
  }
})
