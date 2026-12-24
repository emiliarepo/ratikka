import assert from 'node:assert/strict'
import test from 'node:test'
import {askForDevice,avoidWebGPU,avoidsWebGPU,buildFew,noticeDeath} from '../web/render/gpu/device.js'

const never=()=>new Promise<never>(()=>{})
const later=<T,>(value:T,ms:number)=>new Promise<T>(resolve=>setTimeout(resolve,ms,value))
function browser(requestAdapter:()=>Promise<unknown>){return {requestAdapter} as unknown as Pick<GPU,'requestAdapter'>}
function machine(){
  const seen={asked:undefined as unknown,destroyed:0}
  const device={destroy(){seen.destroyed++}}
  return {seen,device,adapter:{features:new Set(['shader-f16','timestamp-query']),requestDevice:(wish:unknown)=>{seen.asked=wish;return Promise.resolve(device)}}}
}

test('a device comes with all its adapter can do',async()=>{
  const {seen,device,adapter}=machine()
  const answer=await askForDevice(browser(()=>Promise.resolve(adapter)))
  assert.equal(answer.device,device)
  assert.deepEqual(seen.asked,{requiredFeatures:['shader-f16','timestamp-query']})
  await later(0,300)
  assert.equal(seen.destroyed,0)
})

test('silence ends in words that say who was silent',async()=>{
  const {adapter}=machine()
  const [first,second]=await Promise.all([askForDevice(browser(never),{},20),
    askForDevice(browser(()=>Promise.resolve({...adapter,requestDevice:never})),{},20)])
  assert.match(first.why??'',/^no adapter after/)
  assert.match(second.why??'',/^no device after/)
})

test('a refusal is answered at once',async()=>{
  assert.equal((await askForDevice(undefined)).why,'the browser has no WebGPU')
  assert.equal((await askForDevice(browser(()=>Promise.resolve(null)))).why,'no adapter')
  assert.match((await askForDevice(browser(()=>Promise.reject(Error('blocked'))))).why??'',/adapter refused.*blocked/)
})

test('a device that comes too late is given back, and a late adapter makes none',async()=>{
  const slow=machine(),idle=machine()
  const {requestDevice}=slow.adapter
  slow.adapter.requestDevice=async wish=>later(await requestDevice(wish),600) as never
  const answers=await Promise.all([askForDevice(browser(()=>Promise.resolve(slow.adapter)),{},20),
    askForDevice(browser(()=>later(idle.adapter,600)),{},20)])
  assert(answers.every(({device})=>!device))
  await later(0,700)
  assert.equal(slow.seen.destroyed,1)
  assert.equal(idle.seen.asked,undefined)
})

test('a tab that lost WebGPU goes on with WebGL 2, and is told so once',()=>{
  const values=new Map<string,string>()
  const store={getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>void values.set(k,v)}
  assert.equal(avoidsWebGPU(store),false)
  assert.equal(avoidWebGPU(store),true)
  assert.equal(avoidsWebGPU(store),true)
  assert.equal(avoidWebGPU(store),false,'so a second loss ends in words, not in a circle')
  const later=Date.now()+2*3600_000
  assert.equal(avoidsWebGPU(store,later),false,'a later visit in the same tab tries again')
  assert.equal(avoidWebGPU(store,later),true)
  const full={getItem:()=>null,setItem(){throw Error('full')}}
  assert.equal(avoidWebGPU(full),false)
})

test('a device that silently takes no more work counts as lost, once',async()=>{
  let refuses=false
  const told:string[]=[]
  const device={createCommandEncoder(){
    if(refuses)throw Error('Unable to make command encoder.')
    return {} as GPUCommandEncoder
  }}
  noticeDeath(device,why=>told.push(why),20)
  device.createCommandEncoder()
  refuses=true
  assert.throws(()=>device.createCommandEncoder(),/Unable/)
  refuses=false
  await later(0,60)
  assert.deepEqual(told,[],'one refusal that passes is no loss')
  refuses=true
  for(let i=0;i<3;i++)assert.throws(()=>device.createCommandEncoder(),/Unable/)
  await later(0,60)
  assert.throws(()=>device.createCommandEncoder(),/Unable/)
  await later(0,60)
  assert.equal(told.length,1)
  assert.match(told[0],/^takes no work, .*Unable/)
})

test('a phone builds a few shaders at a time, and all of them in the end',async()=>{
  const begun:string[]=[],ends:(()=>void)[]=[]
  const device={createRenderPipelineAsync:(wish:GPURenderPipelineDescriptor)=>new Promise<GPURenderPipeline>((resolve,reject)=>{
    begun.push(`${wish.label} ${wish.multisample?.count}`)
    ends.push(()=>{if(wish.label==='b')reject(Error('bad'));else resolve({label:wish.label} as GPURenderPipeline)})
  })}
  buildFew(device,2)
  // Three uses one object for all.
  const wish={label:'',multisample:{count:0}} as unknown as GPURenderPipelineDescriptor
  const orders=['a','b','c','d'].map((label,count)=>{
    Object.assign(wish,{label})
    Object.assign(wish.multisample!,{count})
    return device.createRenderPipelineAsync(wish).then(made=>made.label,(fault:unknown)=>String(fault))
  })
  assert.deepEqual(begun,['a 0','b 1'])
  ends[1]()
  await later(0,5)
  assert.deepEqual(begun,['a 0','b 1','c 2'],'one that failed makes room too')
  ends[0]();ends[2]()
  await later(0,5)
  ends[3]()
  assert.deepEqual(await Promise.all(orders),['a','Error: bad','c','d'])
})
