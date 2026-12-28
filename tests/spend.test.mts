import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {spend} from '../web/render/panels.js'

test('spent lists are empty and can be filled again',()=>{
  const a=[1.5,2,3],b=['x']
  spend(a,b)
  assert.deepEqual([a,b],[[],[]])
  a.push(4)
  assert.deepEqual(a,[4])
})

// Only Safari's own engine shows whether the room of a list is gone. Chrome lets go of it either way.
const jsc='/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc'
test('Safari lets go of a spent list, also once the code is compiled',{skip:!existsSync(jsc)},()=>{
  const out=execFileSync(jsc,['-e',`const spend=${spend.toString()}
    const size=()=>{gc();gc();return gcHeapSize()/2**20},deep=n=>n?deep(n-1)+1:0
    for(let i=0;i<300000;i++)spend([1.5,2,3])
    const fill=x=>{for(let i=0;i<300000;i++)x.push(i+.5,i*.1,i)}
    const before=size(),held=[]
    for(const kind of [0,1,2]){const x=[];fill(x);held.push(x)}
    const full=size()
    for(const x of held)spend(x)
    deep(3000)
    print(JSON.stringify([full-before,size()-before,held.length]))`],{encoding:'utf8'})
  const [full,left]=JSON.parse(out) as number[]
  assert.ok(full>15,'the lists were there: '+out)
  assert.ok(left<1,'and are gone: '+out)
})
