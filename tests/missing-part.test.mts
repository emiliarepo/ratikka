import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {runInNewContext} from 'node:vm'

const page=readFileSync(new URL('../web/index.html',import.meta.url),'utf8')
const script=/<script>(.*?)<\/script>/s.exec(page)?.[1]??''
/** What a tab remembers. A browser can also refuse to remember anything. */
const memory=(refuses=false)=>{
  const kept=new Map<string,string>(),use=()=>{if(refuses)throw Error('No storage')}
  return {getItem:(key:string)=>{use();return kept.get(key)??null},setItem:(key:string,value:string)=>{use();kept.set(key,value)},
    removeItem:(key:string)=>{use();kept.delete(key)}}
}
/** Load the page with one file missing, and tell what it did. */
function load(sessionStorage:ReturnType<typeof memory>,tagName='SCRIPT'){
  let heard:((event:object)=>void)|undefined,reloads=0
  const problem={hidden:true},reason={textContent:''}
  const document={addEventListener:(type:string,listener:typeof heard,capture:boolean)=>{assert.deepEqual([type,capture],['error',true]);heard=listener},
    getElementById:(id:string)=>id==='problem'?problem:reason,querySelector:()=>({textContent:'A part is missing.'})}
  runInNewContext(script,{document,sessionStorage,location:{reload(){reloads++}}})
  heard?.({target:{tagName}})
  return [reloads,problem.hidden,reason.textContent]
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
