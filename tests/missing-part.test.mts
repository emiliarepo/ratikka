import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {runInNewContext} from 'node:vm'

const page=readFileSync(new URL('../web/index.html',import.meta.url),'utf8')
const script=/<script>(.*?)<\/script>/s.exec(page)?.[1]??''
/** What a tab remembers. A browser can also refuse to remember anything. */
const memory=(refuses=false)=>{
  const kept=new Map<string,string>(),use=()=>{if(refuses)throw Error('No storage')}
  return {getItem:(key:string)=>{use();return kept.get(key)??null},setItem:(key:string,value:string)=>{use();kept.set(key,String(value))},
    removeItem:(key:string)=>{use();kept.delete(key)}}
}
/** A page before its scripts have loaded. */
function open(sessionStorage:ReturnType<typeof memory>,localStorage=memory()){
  let heard:((event:object)=>void)|undefined,arrived:(()=>void)|undefined,late:(()=>void)|undefined,reloads=0
  const problem={hidden:true},reason={textContent:''}
  const document={addEventListener:(type:string,listener:typeof heard,capture:boolean)=>{assert.deepEqual([type,capture],['error',true]);heard=listener},
    getElementById:(id:string)=>id==='problem'?problem:reason,querySelector:()=>({textContent:'A part is missing.'})}
  runInNewContext(script,{document,sessionStorage,localStorage,location:{reload(){reloads++}},
    addEventListener:(type:string,listener:typeof arrived)=>{assert.equal(type,'ratikka-arrived');arrived=listener},
    setTimeout:(say:(text:string)=>void,ms:number,text:string)=>{assert.equal(ms,20000);late=()=>{say(text)};return 1},
    clearTimeout:()=>{late=undefined}})
  return {fail:(tagName:string)=>heard?.({target:{tagName}}),wait:()=>late?.(),arrive:()=>arrived?.(),
    get state(){return [reloads,problem.hidden,reason.textContent]}}
}
/** Load the page with one file missing, and tell what it did. */
function load(sessionStorage:ReturnType<typeof memory>,tagName='SCRIPT'){
  const page=open(sessionStorage)
  page.fail(tagName)
  return page.state
}

test('a page without one of its scripts fetches itself again once, and then says so',()=>{
  const tab=memory()
  assert.deepEqual(load(tab),[1,true,''])
  assert.deepEqual(load(tab),[0,false,'A part is missing.'])
  assert.deepEqual(load(tab),[0,false,'A part is missing.'])
  // Without a memory it could go round for ever, and a picture is no reason to reload.
  assert.deepEqual(load(memory(true)),[0,false,'A part is missing.'])
  assert.deepEqual(load(memory(),'IMG'),[0,true,''])
})

test('a page whose game does not start says so, and more the second time, but never reloads by itself',()=>{
  const tab=memory(),device=memory(),slow='The game has not started yet. The connection may be slow.'
  const first=open(tab,device)
  first.wait()
  assert.deepEqual(first.state,[0,false,slow])
  // It was only slow.
  first.arrive()
  assert.equal(first.state[1],true)
  const second=open(tab,device)
  second.wait()
  assert.deepEqual(second.state,[0,false,slow+' If this goes on, close the browser completely and open it again.'])
  assert.equal(device.getItem('ratikka.v1.unopened'),'2')
  const quick=open(tab,device)
  quick.arrive()
  quick.wait()
  assert.deepEqual(quick.state,[0,true,''])
})

test('a part that loads later is fetched again before the game starts, and only told after that',async()=>{
  let reloads=0,told=0
  const tab=memory(),{sessionStorage,location}=globalThis
  Object.assign(globalThis,{location:{reload(){reloads++}}})
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,writable:true,value:tab})
  const gone=()=>Promise.reject(TypeError('Importing a module script failed.'))
  /** A new page, with a memory of its own but the same tab. */
  const visit=async(n:number)=>await import('../web/core/part.js?'+n) as typeof import('../web/core/part.js')
  try{
    const first=await visit(1)
    assert.equal(await first.part(Promise.resolve(7)),7)
    // Two parts are missing. The page goes away once, and neither goes on or fails before that.
    const ended=await Promise.race([first.part(gone()).then(()=>'on',()=>'failed'),first.part(gone()).then(()=>'on',()=>'failed'),
      new Promise(resolve=>setTimeout(resolve,5,'waits'))])
    assert.deepEqual([ended,reloads],['waits',1])
    const second=await visit(2)
    await assert.rejects(second.part(gone()),{message:second.MISSING})
    assert.equal(reloads,1)
    // The next page has everything until the trip is under way.
    const third=await visit(3)
    third.started(()=>{told++})
    await assert.rejects(third.part(gone()),{message:third.MISSING})
    assert.deepEqual([reloads,told,tab.getItem('ratikka.refetched')],[1,1,null])
  }finally{
    Object.defineProperty(globalThis,'sessionStorage',{configurable:true,writable:true,value:sessionStorage})
    Object.assign(globalThis,{location})
  }
})
