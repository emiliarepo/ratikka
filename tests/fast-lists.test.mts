import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {test} from 'node:test'
import {pathToFileURL} from 'node:url'

const jsc='/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc'

// The copy that the game loads, not the one in node_modules.
const three=join(process.cwd(),'web/vendor/build/three.nodes.js')

test('shader nodes still answer to numbers',async()=>{
  const {mat4,vec3}=await import(pathToFileURL(three).href) as Pick<typeof import('three/tsl'),'mat4'|'vec3'>
  const view=mat4().toVar() as unknown as {type:string}[][]
  assert.equal(view[1]?.constructor.name,'ArrayElementNode')
  assert.equal(view[1],view[1])
  assert.equal(view[1]?.[2]?.constructor.name,'ArrayElementNode')
  assert.equal((vec3(1,2,3) as unknown as {type:string}[])[0]?.constructor.name,'ArrayElementNode')
})

test('three.js leaves the lists of the page alone',async context=>{
  // An object with numbers that others already inherit from is what slows every list down in Safari.
  const {Node}=await import(pathToFileURL(three).href) as {Node:{prototype:object}}
  const parent=Object.getPrototypeOf(Node.prototype) as object
  assert.ok(Object.hasOwn(Node.prototype,'0')&&Object.hasOwn(Node.prototype,'31'),'the class itself has the numbers')
  assert.ok(!('0' in parent)&&!('31' in parent),'and what it inherits from has none, see scripts/vendor.mts')
  if(!existsSync(jsc)){
    context.diagnostic("The kept room was not measured. That needs Safari's script engine, so a Mac.")
    return
  }
  const folder=mkdtempSync(join(tmpdir(),'lists-')),script=join(folder,'lists.mjs')
  // Of twelve lists of a megabyte. The collector may still see the last one on the stack.
  const kept=(setup:string)=>{
    writeFileSync(script,`globalThis.self=globalThis.window=globalThis
${setup}
globalThis.held=[]
gc();gc()
const before=gcHeapSize()
for(let k=0;k<12;k++){
  const list=[]
  for(let i=0;i<40000;i++)list.push(i*.37,i*.11+.5,i)
  Reflect.set(list,'length',0)
  held.push(list)
}
gc();gc()
print((gcHeapSize()-before)/2**20)`)
    return Number(execFileSync(jsc,['-m',script],{encoding:'utf8'}).trim().split('\n').at(-1))
  }
  try{
    assert.ok(kept(`await import(${JSON.stringify(three)})`)<3,'three.js makes every list of the page keep its room, see scripts/vendor.mts')
    // What three.js did: a number on an object that others already inherit from.
    assert.ok(kept("const parent={};Object.create(parent);Object.defineProperty(parent,'0',{get(){return 1}})")>9,'this test no longer sees slow lists')
  }finally{
    rmSync(folder,{recursive:true})
  }
})
