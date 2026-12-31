import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtemp,mkdir,readdir,readFile,realpath,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {test} from 'node:test'
import {fileURLToPath,pathToFileURL} from 'node:url'

const tool=fileURLToPath(new URL('../scripts/bundle.mjs',import.meta.url))

test('a packaged site keeps its behaviour and addresses in a few hashed scripts',async()=>{
  const site=await realpath(await mkdtemp(path.join(tmpdir(),'bundle-')))
  const put=async(name:string,text:string)=>{
    await mkdir(path.dirname(path.join(site,name)),{recursive:true})
    await writeFile(path.join(site,name),text)
  }
  try{
    await put('package.json','{"type":"module"}')
    await put('index.html','<head><script type="importmap">{"imports":{"three":"./vendor/three.js","three/tsl":"./vendor/tsl.js","three/addons/":"./vendor/addons/"}}</script></head>'+
      '<script type="module" src="./main.js"></script>')
    await put('play/index.html','<script type="module" src="../main.js"></script>')
    await put('data.html','<script type="module" src="/ui/data.js"></script>')
    await put('404.html','<p>Missing</p>')
    await put('vendor/three.js','export const depth=3')
    await put('vendor/tsl.js','export const nodes=5')
    await put('vendor/addons/loaders/pack.js',"import {depth} from 'three'\nexport const unpack=depth*2")
    await put('vendor/basis/basis_transcoder.js','var BASIS=1')
    await put('vendor/LICENSE','kept')
    await put('main.js',`import {depth} from 'three'
      import {nodes} from 'three/tsl'
      import {city} from './core/address.js'
      export {depth,nodes,city}
      export const packed=()=>import('three/addons/loaders/pack.js')
      export {track,worker} from './audio/score.js'
      export const station=()=>import('./metro/hall.js')
      export const game=()=>import('./app.js')`)
    await put('app.js',`import {unpack} from 'three/addons/loaders/pack.js'
      import {name} from './metro/hall.js'
      export const start=()=>unpack+name`)
    await put('ui/data.js',`export {city} from '../core/address.js'`)
    await put('core/address.js',`export const city=new URL('../city/',import.meta.url).href`)
    await put('core/roads.js','export const lanes=2')
    await put('audio/score.js',`export const track=new URL('./tracks/menu.mp3',import.meta.url).href
      export const worker=new URL('../core/roads.js',import.meta.url).href`)
    await put('metro/hall.js','export const name="Kaitaa"')

    const run=spawnSync(process.execPath,[tool,site],{encoding:'utf8'})
    assert.equal(run.status,0,run.stderr)

    const files=(await readdir(site,{recursive:true})).map(name=>name.split(path.sep).join('/'))
    const scripts=files.filter(name=>name.endsWith('.js')&&!name.startsWith('vendor/basis/'))
    assert.ok(files.includes('vendor/basis/basis_transcoder.js'),'a worker reads this as text')
    assert.ok(scripts.every(name=>/^app\/[\w-]+-[\w]{8}\.js$/.test(name)),scripts.join(' '))
    assert.ok(files.includes('vendor/LICENSE'))

    const root=pathToFileURL(site+path.sep).href
    const html=await readFile(path.join(site,'index.html'),'utf8')
    assert.doesNotMatch(html,/importmap/)
    const named=[...html.matchAll(/(?:src|href)="\.\/(app\/[^"]+)"/g)].map(match=>match[1])
    assert.ok(named.length>1&&named.every(name=>scripts.includes(name)),'every named script exists')
    const play=await readFile(path.join(site,'play/index.html'),'utf8')
    assert.deepEqual([...play.matchAll(/="\.\.\/(app\/[^"]+)"/g)].map(match=>match[1]),named,'a page in a folder gets the same scripts')
    assert.match(await readFile(path.join(site,'data.html'),'utf8'),/src="\/app\/data-\w+\.js"/)
    const game=html.match(/<template id="game-scripts">(.*?)<\/template>/s)?.[1]??''
    const later=[...game.matchAll(/modulepreload" href="\.\/(app\/[^"]+)"/g)].map(match=>match[1])
    assert.ok(later.some(name=>name.startsWith('app/app-'))&&later.length>1,'the game and what it imports are named, for when somebody starts it')
    assert.ok(html.indexOf('</template>')<html.indexOf('<script'),'the list is there before the script that reads it')
    const main=await import(root+named.at(-1)) as Record<string,unknown>&{packed:()=>Promise<{unpack:number}>;station:()=>Promise<{name:string}>}
    assert.equal(main.depth,3)
    assert.equal(main.nodes,5)
    assert.equal((await main.packed()).unpack,6)
    assert.equal(main.city,root+'city/')
    assert.equal(main.track,root+'audio/tracks/menu.mp3')
    assert.equal((await main.station()).name,'Kaitaa')
    const worker=await import(String(main.worker)) as {lanes:number}
    assert.equal(worker.lanes,2)
  }finally{await rm(site,{recursive:true,force:true})}
})
