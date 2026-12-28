import assert from 'node:assert/strict'
import {execFile,spawn} from 'node:child_process'
import {copyFile,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {createServer} from 'node:net'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {test} from 'node:test'
import {fileURLToPath,pathToFileURL} from 'node:url'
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
  const naming="export function names(){return ['nodeVar','nodeConst','nodeUniform']}\n"
  const files=[
    ['build/three.webgpu.js',"export {core} from './three.core.js'\nexport {geometry} from './geometry.js'\nexport {ArrayNode} from './three.nodes.js'\n"+naming],
    ['build/three.tsl.js',"export {core} from './three.core.js'\n"],
    ['build/geometry.js',"export {geometry} from './nested/primitive.js'\n"],
    ['build/nested/primitive.js','export const geometry=1\n'],
    ['build/three.core.js','export const core=1\n'],
    ['LICENSE','fixture license\n']
  ]
  // Shader nodes get their numbers as three.js gives them, on an object that others already inherit from.
  const nodes=`class EventDispatcher {}
class Node extends EventDispatcher {
}
const NodeChaining = Object.create( Object.getPrototypeOf( Node.prototype ) );
Object.setPrototypeOf( Node.prototype, NodeChaining );
class ArrayNode extends Node {}
const proto = { x: { get() { return 'x'; } } };
for ( let i = 0; i < 32; i ++ ) proto[ i ] = { get() { return i; }, set() {} };
Object.defineProperties( NodeChaining, proto );
export { Node, ArrayNode };
`
  const nodesFile=join(three,'build','three.nodes.js')
  // The loader for the scans keeps its folders below addons, and what unpacks them goes beside it.
  const addons=[
    ['loaders/KTX2Loader.js',"import {pool} from '../utils/WorkerPool.js'\nimport {Loader} from 'three'\nexport {pool,Loader}\n"],
    ['utils/WorkerPool.js','export const pool=1\n']
  ],basis=[['basis_transcoder.wasm','fixture wasm\n']]
  const made=['var invokerFn=newFunc(Function,args)(...closureArgs);','var invokerFunction=newFunc(Function,params)(...args);','return function(){return Function}()("return this")()']
  const jsm=(...names:string[])=>join(three,'examples','jsm',...names)
  await Promise.all([join(three,'build','nested'),jsm('loaders'),jsm('utils'),jsm('libs','basis')].map(folder=>mkdir(folder,{recursive:true})))
  await mkdir(join(root,'scripts'))
  await copyFile(script('vendor'),join(root,'scripts','vendor.mjs'))
  for(const [path,data] of files)await writeFile(join(three,path),data)
  for(const [path,data] of addons)await writeFile(jsm(path),data)
  for(const [path,data] of basis)await writeFile(jsm('libs','basis',path),data)
  await writeFile(jsm('libs','basis','basis_transcoder.js'),made.join('\n'))
  await writeFile(nodesFile,nodes)
  await writeFile(join(root,'package.json'),'{"type":"module"}')

  const result=await run(process.execPath,[join(root,'scripts','vendor.mjs')])
  assert.match(result.stdout,/Prepared 7 offline Three\.js files/)
  for(const [folder,copied] of [['',files],['addons',addons],['basis',basis]] as const)
    for(const [path,data] of copied){
      const built=await readFile(join(root,'web','vendor',folder,path),'utf8')
      if(path==='build/three.webgpu.js'){
        assert.equal(built.split('export function names')[0],data.slice(0,-naming.length))
        const {names}=await import(pathToFileURL(join(root,'web','vendor',folder,path)).href)
        for(const limitedMemory of [false,true])for(const isWebGPUBackend of [false,true]){
          const generated=names.call({renderer:{limitedMemory,backend:{isWebGPUBackend}}})
          assert.deepEqual(generated,limitedMemory&&isWebGPUBackend?['rV','rC','rU']:['nodeVar','nodeConst','nodeUniform'])
        }
      }else assert.equal(built,data)
    }

  // The numbers move to the class itself, and the names stay where they were.
  const {Node,ArrayNode}=await import(pathToFileURL(join(root,'web','vendor','build','three.nodes.js')).href) as
    {Node:{prototype:object};ArrayNode:new()=>Record<string,unknown>}
  const node=new ArrayNode()
  assert.deepEqual([node[0],node[31],node.x],[0,31,'x'])
  assert.ok(Object.hasOwn(Node.prototype,'0')&&!('0' in (Object.getPrototypeOf(Node.prototype) as object)))
  await writeFile(nodesFile,nodes.replace('Object.defineProperties( NodeChaining, proto );',''))
  await assert.rejects(run(process.execPath,[join(root,'scripts','vendor.mjs')]),/shader nodes of this Three\.js are others/)
  await rm(nodesFile)
  await assert.rejects(run(process.execPath,[join(root,'scripts','vendor.mjs')]),/three\.nodes\.js/)
  await writeFile(nodesFile,nodes)

  // The desktop game allows no code out of text.
  assert.doesNotMatch(await readFile(join(root,'web','vendor','basis','basis_transcoder.js'),'utf8'),/\bFunction\b/)
  await writeFile(jsm('libs','basis','basis_transcoder.js'),made.slice(1).join('\n'))
  await assert.rejects(run(process.execPath,[join(root,'scripts','vendor.mjs')]),/another one/)

  // Without the loader the build stops here.
  await rm(jsm('loaders','KTX2Loader.js'))
  await assert.rejects(run(process.execPath,[join(root,'scripts','vendor.mjs')]),/KTX2Loader/)
})
