import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {posix} from 'node:path'

const LEVELS='src/render/levels.ts'
/** A file and all that comes with it before a line of it runs. What `import()` fetches comes later. */
function together(first:string,read:(file:string)=>string|undefined){
  const files=new Map<string,string>(),open=[first]
  for(let file;(file=open.pop())!==undefined;){
    const text=files.has(file)?undefined:read(file)
    if(text===undefined)continue
    files.set(file,text)
    for(const [,from] of text.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^'"]*?\bfrom\s*)?['"](\.[^'"]+)\.js['"]/gm))open.push(posix.join(posix.dirname(file),from)+'.ts')
  }
  return files
}
/** Files that may ask for the graphics step while the page has not chosen it yet, and would get the recommended one. */
const tooEarly=(files:ReadonlyMap<string,string>)=>[...files].filter(([file,text])=>file!==LEVELS&&/\binitialLevel\b/.test(text)).map(([file])=>file)
const source=(file:string)=>existsSync(file)?readFileSync(file,'utf8'):undefined

test('the page chooses the graphics step before any file comes that asks for it',()=>{
  const first=together('src/main.ts',source)
  assert.ok(first.has(LEVELS)&&first.size>5)
  assert.deepEqual(tooEarly(first),[],'fetch it with import(), which runs after startGraphics')
  const main=first.get('src/main.ts')??'',chosen=main.search(/^startGraphics\(/m),begins=main.search(/^if\(shouldBypass\(\)\)/m)
  assert.ok(chosen>0&&chosen<begins)
  assert.ok(tooEarly(together('src/app.ts',source)).length>50,'the check sees who asks')
})

test('the check follows files that others bring with them, but no types',()=>{
  const made=new Map(Object.entries({
    'src/main.ts':"import {a} from './a.js'\nimport type {B} from './b.js'\nimport('./c.js')",
    'src/a.ts':"export {\n  deep,\n} from './sub/d.js'",
    'src/b.ts':'initialLevel','src/c.ts':'initialLevel','src/sub/d.ts':"import '../e.js'\nimport {initialLevel} from '../render/levels.js'",
    'src/e.ts':'','src/render/levels.ts':'export let initialLevel',
  }))
  const files=together('src/main.ts',f=>made.get(f))
  assert.deepEqual([...files.keys()].sort(),['src/a.ts','src/e.ts','src/main.ts',LEVELS,'src/sub/d.ts'].sort())
  assert.deepEqual(tooEarly(files),['src/sub/d.ts'])
})
