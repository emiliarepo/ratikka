import assert from 'node:assert/strict'
import {execFile,spawn} from 'node:child_process'
import {copyFile,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {createServer} from 'node:net'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'

const script=(name:string)=>fileURLToPath(new URL('../scripts/'+name+'.mjs',import.meta.url))
const run=promisify(execFile)

async function availablePort():Promise<number>{
  const listener=createServer()
  await new Promise<void>((ready,fail)=>{
    listener.once('error',fail).listen(0,'127.0.0.1',ready)
  })
  const address=listener.address()
  await new Promise<void>((ready,fail)=>listener.close(error=>error?fail(error):ready()))
  assert(address&&typeof address!=='string','expected a TCP loopback port')
  return address.port
}

test('the local CLI serves files, HEAD and missing requests from the chosen root',{timeout:10_000},async t=>{
  const root=await mkdtemp(join(tmpdir(),'ratikka-local-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  await writeFile(join(root,'index.html'),'<title>fixture</title>')
  await writeFile(join(root,'route.json'),'{"name":"12"}')
  await mkdir(join(root,'empty'))
  await mkdir(join(root,'landing'))
  await writeFile(join(root,'landing','index.html'),'<title>front page</title>')
  const port=await availablePort()
  const child=spawn(process.execPath,[script('local'),String(port),root],{stdio:['ignore','pipe','inherit']})
  const lines=createInterface({input:child.stdout})
  t.after(()=>{lines.close();child.kill()})
  await new Promise<void>((ready,fail)=>{
    child.once('error',fail)
    child.once('exit',code=>fail(Error('Local server exited: '+code)))
    lines.once('line',line=>{
      const expected='RATIKKA running at http://127.0.0.1:'+port+'/'
      if(line===expected)ready()
      else fail(Error('Unexpected startup output: '+line))
    })
  })

  const base='http://127.0.0.1:'+port
  const page=await fetch(base+'/')
  assert.equal(page.status,200)
  assert.equal(await page.text(),'<title>fixture</title>')
  assert.equal(page.headers.get('content-type'),'text/html; charset=utf-8')
  assert.equal(page.headers.get('cache-control'),'no-store')

  assert.equal(await (await fetch(base+'/play/?qa')).text(),'<title>fixture</title>','the game answers at its published address too')
  assert.equal(await (await fetch(base+'/landing/')).text(),'<title>front page</title>')

  const head=await fetch(base+'/route.json',{method:'HEAD'})
  assert.equal(head.status,200)
  assert.equal(head.headers.get('content-type'),'application/json')
  assert.equal(head.headers.get('content-length'),String(Buffer.byteLength('{"name":"12"}')))
  assert.equal(await head.text(),'')
  assert.equal((await fetch(base+'/missing')).status,404)
  assert.equal((await fetch(base+'/empty')).status,404)
  assert.equal((await fetch(base+'/', {method:'POST'})).status,405)
})

test('the vendor CLI copies the entrypoint, its relative dependencies and the license',{timeout:10_000},async t=>{
  const root=await mkdtemp(join(tmpdir(),'ratikka-vendor-'))
  t.after(()=>rm(root,{recursive:true,force:true}))
  const three=join(root,'node_modules','three')
  const files=[
    ['build/three.module.js',"export {geometry} from './geometry.js'\n"],
    ['build/three.webgpu.js',"export {core} from './three.core.js'\n"],
    ['build/three.tsl.js',"export {core} from './three.core.js'\n"],
    ['build/geometry.js',"export {geometry} from './nested/primitive.js'\n"],
    ['build/nested/primitive.js','export const geometry=1\n'],
    ['build/three.core.js','export const core=1\n'],
    ['LICENSE','fixture license\n']
  ]
  await mkdir(join(three,'build','nested'),{recursive:true})
  await mkdir(join(root,'scripts'))
  await copyFile(script('vendor'),join(root,'scripts','vendor.mjs'))
  for(const [path,data] of files)await writeFile(join(three,path),data)

  const result=await run(process.execPath,[join(root,'scripts','vendor.mjs')])
  assert.match(result.stdout,/Prepared 7 offline Three\.js files/)
  for(const [path,data] of files)assert.equal(await readFile(join(root,'web','vendor',path),'utf8'),data)
})
