import test from 'node:test'
import assert from 'node:assert/strict'

const revision='a'.repeat(64)
Object.defineProperty(globalThis,'document',{value:{querySelector:(name:string)=>name.includes('"ratikka-city"')?{content:revision}:null},configurable:true})
const {askAhead,cityFetch,forgetAhead}=await import('../web/core/ahead.js')
const {asset}=await import('../web/core/city-url.js')

/** A host that counts what it is asked for. */
async function host(run:(asked:string[])=>Promise<void>){
  const own=globalThis.fetch,asked:string[]=[]
  globalThis.fetch=input=>{
    asked.push(String(input).split('/').at(-1)!)
    return Promise.resolve(new Response('again'))
  }
  try{await run(asked)}finally{globalThis.fetch=own;forgetAhead()}
}
const text=async(name:string,options?:RequestInit)=>(await cityFetch(asset(name),options)).text()

test('a file that was asked for ahead goes to its first reader, and is not kept',()=>host(async asked=>{
  const early:string[]=[]
  askAhead(['a.rc','b.rc'],url=>{early.push(url.href);return Promise.resolve(new Response('early'))})
  assert.equal(await text('a.rc'),'early')
  assert.deepEqual(early,[asset('a.rc').href,asset('b.rc').href])
  assert.deepEqual(asked,[])
  assert.equal(await text('a.rc'),'again')
  forgetAhead()
  assert.equal(await text('b.rc'),'again')
  assert.deepEqual(asked,['a.rc','b.rc'])
}))

test('a lost or missing file is asked for again by its reader',()=>host(async asked=>{
  askAhead(['lost.rc'],()=>Promise.reject(Error('lost')))
  askAhead(['none.rc'],()=>Promise.resolve(new Response('',{status:404})))
  assert.deepEqual([await text('lost.rc'),await text('none.rc')],['again','again'])
  assert.deepEqual(asked,['lost.rc','none.rc'])
}))

test('files come a few at a time, in the order the game needs them',()=>host(async()=>{
  const early:string[]=[],done:(()=>void)[]=[]
  askAhead(['1.rc','2.rc','3.rc','4.rc','5.rc'],url=>{
    early.push(url.href.split('/').at(-1)!)
    return new Promise(resolve=>done.push(()=>resolve(new Response('early'))))
  })
  await new Promise(resolve=>setTimeout(resolve))
  assert.deepEqual(early,['1.rc','2.rc','3.rc'])
  done[1]()
  await new Promise(resolve=>setTimeout(resolve,5))
  assert.deepEqual(early,['1.rc','2.rc','3.rc','5.rc'])
}))
