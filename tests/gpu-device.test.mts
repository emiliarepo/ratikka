import assert from 'node:assert/strict'
import test from 'node:test'
import {askForDevice,avoidWebGPU,avoidsWebGPU,noticeDeath,startsWithWebGL} from '../web/render/gpu/device.js'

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

test('computers start with WebGPU, phones and tablets with WebGL 2 unless asked',()=>{
  const at=(search='',pathname='/play/')=>({search,pathname})
  const safari='AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',chrome='AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'
  const mac='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) '
  const phones:[string,string,number][]=[
    ['Safari on iPhone',`Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${safari}`,5],
    ['Chrome on iPhone','Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.0.0 Mobile/15E148 Safari/604.1',5],
    ['Safari on iPad, which says Mac',mac+safari,5],
    ['Safari on iPad, mobile site',`Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) ${safari}`,5],
    ['Chrome on Android',`Mozilla/5.0 (Linux; Android 10; K) ${chrome}`,5],
    ['Firefox on Android','Mozilla/5.0 (Android 16; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0',5],
  ]
  const computers:[string,string,number][]=[
    ['Safari on Mac',mac+safari,0],
    ['Chrome on Mac',mac+chrome,0],
    ['Windows with a touch screen',`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chrome}`,10],
    ['Chromebook with a touch screen',`Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) ${chrome}`,10],
    ['Linux',`Mozilla/5.0 (X11; Linux x86_64) ${chrome}`,0],
  ]
  for(const [name,userAgent,maxTouchPoints] of phones){
    const who={userAgent,maxTouchPoints}
    assert.equal(startsWithWebGL(who,at()),true,name)
    assert.equal(startsWithWebGL(who,at('?webgpu')),false,name+' asks for WebGPU')
    assert.equal(startsWithWebGL(who,at('?direct&webgpu')),false,name+' asks for WebGPU')
    assert.equal(startsWithWebGL(who,at('','/webgpu/')),false,name+' on the page of the beta')
  }
  for(const [name,userAgent,maxTouchPoints] of computers)assert.equal(startsWithWebGL({userAgent,maxTouchPoints},at()),false,name)
})
