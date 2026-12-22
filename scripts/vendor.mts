// Only the ES modules used in the offline client are copied into the app.
import {mkdir,copyFile,readFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const base=path.join(root,'node_modules/three')
const destination=path.join(root,'web/vendor')
const modules=new Set(['build/three.webgpu.js','build/three.tsl.js','build/three.module.js','build/three.core.js','LICENSE'])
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
console.log('Prepared',modules.size,'offline Three.js files')
