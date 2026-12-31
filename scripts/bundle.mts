// Join the scripts of a packaged site into a few files with hashed names. Play from
// web/ needs none of this: the packager runs it on its own staged copy.
import {createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {readdir,readFile,rm,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {build,type BuildOptions,type Metafile,type Plugin} from 'esbuild'

const site=path.resolve(process.argv[2]??'')
if(process.argv[2]===undefined||!existsSync(path.join(site,'index.html')))throw Error('Name a staged site to bundle')
/** One level down, so an address relative to a script needs only its old folder. */
const folder='app'
const posix=(name:string)=>name.split(path.sep).join('/')
const local=(name:string)=>posix(path.relative(site,path.resolve(site,name)))

const pages=new Map<string,string>()
const files=(await readdir(site,{recursive:true})).map(posix).sort()
for(const name of files)if(name.endsWith('.html'))pages.set(name,await readFile(path.join(site,name),'utf8'))
// What unpacks textures is read as text for a worker of its own, by its name.
const scripts=files.filter(name=>name.endsWith('.js')&&!name.startsWith('vendor/basis/'))

const importMap=/\s*<script type="importmap">(.*?)<\/script>/s
const entry=/<script type="module" src="([^"]+)"><\/script>/g
/** A page names a script from the site's root or from its own folder. */
const named=(page:string,source:string)=>source.startsWith('/')?source.slice(1):path.posix.join(path.posix.dirname(page),source)
const link=(page:string,source:string,file:string)=>source.startsWith('/')?'/'+file:
  path.posix.relative(path.posix.dirname(page),file).replace(/^(?!\.\.\/)/,'./')
// A worker, or a module a worker loads, is named by its address.
const address=/new URL\((['"])([^'"]+\.js)\1,\s*import\.meta\.url\)/g
const addresses=new RegExp(address.source+'|import\\.meta\\.url','g')

const alias:Record<string,string>={}
for(const [page,html] of pages){
  const map=importMap.exec(html)?.[1]
  if(map===undefined)continue
  const {imports}=JSON.parse(map) as {imports:Record<string,string>}
  for(const [name,file] of Object.entries(imports))alias[name.replace(/\/$/,'')]=path.join(site,named(page,file))
}
const workers=new Set<string>(),sources=new Map<string,string>(),all=createHash('sha256')
for(const name of scripts){
  const source=await readFile(path.join(site,name),'utf8')
  sources.set(name,source)
  all.update(name+'\0'+source+'\0')
  if(name.startsWith('vendor/'))continue
  for(const match of source.matchAll(address))workers.add(posix(path.join(path.dirname(name),match[2])))
}
// A worker's own code can name a worker, so its name comes from the sources instead of the result.
const stamp=all.digest('hex').slice(0,8)
const workerFile=(name:string)=>path.basename(name,'.js')+'-'+stamp

/** Scripts move to one folder. Addresses relative to them keep meaning the old place. */
const relocate:Plugin={name:'relocate',setup(run){
  run.onLoad({filter:/\.js$/},({path:file})=>{
    const name=local(file)
    const contents=sources.get(name)?.replace(addresses,(_,_quote,target?:string)=>target===undefined
      ?`new URL('../${name}',import.meta.url).href`
      :`new URL('./${workerFile(target)}.js',import.meta.url)`)
    return {contents}
  })
}}
const shared={
  absWorkingDir:site,outdir:folder,bundle:true,format:'esm',target:'es2023',alias,
  // Names stay readable in the errors players report.
  minifyWhitespace:true,minifySyntax:true,
  entryNames:'[name]-[hash]',chunkNames:'[name]-[hash]',plugins:[relocate],logLevel:'warning',
} satisfies BuildOptions

const outputs:Metafile['outputs']={},hashed=new Map<string,string>()
async function bundle(options:BuildOptions){
  const {metafile}=await build({...shared,...options,metafile:true})
  Object.assign(outputs,metafile.outputs)
  for(const [name,{entryPoint}] of Object.entries(metafile.outputs))if(entryPoint!==undefined)hashed.set(local(entryPoint),name)
}
await bundle({entryPoints:[...workers],entryNames:'[name]-'+stamp})
const entries=new Set([...pages].flatMap(([page,html])=>[...html.matchAll(entry)].map(match=>named(page,match[1]))))
await bundle({entryPoints:[...entries],splitting:true})

/** Everything a script imports before it can run, so nothing is discovered late. */
function needed(name:string,found=new Set<string>()){
  for(const {path:next,kind} of outputs[name]?.imports??[])if(kind==='import-statement'&&!found.has(next)){
    found.add(next)
    needed(next,found)
  }
  return found
}
/** The game comes only when somebody wants it. src/main.ts then asks for all of it at once, instead of file by file. */
const game=hashed.get('app.js')
for(const [name,html] of pages){
  const text=html.replace(importMap,'').replace(entry,(_,source:string)=>{
    const output=hashed.get(named(name,source))
    if(output===undefined)throw Error('No bundle for '+source)
    const own=needed(output),preload=(file:string)=>`<link rel="modulepreload" href="${link(name,source,file)}">\n  `
    const later=game!==undefined&&named(name,source)==='main.js'?[game,...needed(game)].filter(file=>!own.has(file)):[]
    return [...own].map(preload).join('')+(later.length?`<template id="game-scripts">\n  ${later.map(preload).join('')}</template>\n  `:'')+
      `<script type="module" src="${link(name,source,output)}"></script>`
  })
  await writeFile(path.join(site,name),text)
}
for(const name of scripts)await rm(path.join(site,name))
const bytes=Object.values(outputs).reduce((sum,file)=>sum+file.bytes,0)
console.log(`Bundled ${scripts.length} scripts into ${Object.keys(outputs).length} · ${bytes.toLocaleString('en')} bytes`)
