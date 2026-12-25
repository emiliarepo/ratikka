// Only the ES modules used in the offline client are copied into the app.
import {mkdir,copyFile,readFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const base=path.join(root,'node_modules/three')
const destination=path.join(root,'web/vendor')
const modules=new Set(['build/three.webgpu.js','build/three.tsl.js','build/three.core.js','LICENSE'])
for(const source of modules){
  const filename=path.join(base,source)
  const output=path.join(destination,source)
  await mkdir(path.dirname(output),{recursive:true})
  await copyFile(filename,output)
  if(!source.endsWith('.js'))continue
  const js=await readFile(filename,'utf8')
  for(const match of js.matchAll(/from\s+['"](\.[^'"]+\.js)['"]/g)){
    const dependency=match[1]
    if(dependency===undefined)continue
    const name=path.normalize(path.join(path.dirname(source),dependency))
    if(name.startsWith('..'))throw new Error('Unexpected three.js module path')
    modules.add(name)
  }
}
// Three's own loader for compressed textures, and what unpacks them. Its folders stay, since it finds its parts by them.
const addons=new Set(['loaders/KTX2Loader.js'])
for(const name of addons){
  const from=path.join(base,'examples/jsm',name),to=path.join(destination,'addons',name)
  await mkdir(path.dirname(to),{recursive:true})
  await copyFile(from,to)
  for(const match of (await readFile(from,'utf8')).matchAll(/from\s+['"](\.[^'"]+\.js)['"]/g))addons.add(path.normalize(path.join(path.dirname(name),match[1])))
}
await mkdir(path.join(destination,'basis'),{recursive:true})
for(const name of ['basis_transcoder.js','basis_transcoder.wasm'])
  await copyFile(path.join(base,'examples/jsm/libs/basis',name),path.join(destination,'basis',name))
console.log('Prepared',modules.size,'offline Three.js files')
