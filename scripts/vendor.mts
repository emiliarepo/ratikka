// Only the ES modules used in the offline client are copied into the app.
import {mkdir,copyFile,readFile,writeFile} from 'node:fs/promises'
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
const basis=(name:string)=>path.join(base,'examples/jsm/libs/basis',name)
await copyFile(basis('basis_transcoder.wasm'),path.join(destination,'basis/basis_transcoder.wasm'))
// The unpacker makes two of its functions out of text, which the content policy of the desktop game forbids.
// These do the same as plain functions. They follow what Emscripten itself writes with DYNAMIC_EXECUTION=0.
const plain:readonly (readonly [string,string])[]=[
  ['var invokerFn=newFunc(Function,args)(...closureArgs);',`var invokerFn=function(...given){
if(given.length!==argCount-2)throwBindingError(\`function \${humanName} called with \${given.length} arguments, expected \${argCount-2}\`);
var destructors=needsDestructorStack?[]:null,first=isClassMethodFunc?1:2,wired=isClassMethodFunc?[argTypes[1]["toWireType"](destructors,this)]:[];
for(var i=0;i<argCount-2;++i)wired.push(argTypes[i+2]["toWireType"](destructors,given[i]));
var rv=cppInvokerFunc(cppTargetFunc,...wired);
if(needsDestructorStack)runDestructors(destructors);
else for(var i=first;i<argTypes.length;++i)if(argTypes[i].destructorFunction!==null)argTypes[i].destructorFunction(wired[i-first]);
if(returns)return argTypes[0]["fromWireType"](rv)};`],
  ['var invokerFunction=newFunc(Function,params)(...args);',`var invokerFunction=function(obj,func,destructorsRef,packed){
var offset=0,given=types.map(type=>{var value=type.readValueFromPointer(packed+offset);offset+=type["argPackAdvance"];return value});
var rv=kind===1?new func(...given):kind===0?func.call(obj,...given):func.call(...given);
if(!retType.isVoid)return emval_returnValue(retType,destructorsRef,rv)};`],
  ['return function(){return Function}()("return this")()','return self'],
]
let unpacker=await readFile(basis('basis_transcoder.js'),'utf8')
for(const [text,code] of plain){
  if(unpacker.split(text).length!==2)throw Error('The Basis unpacker of this Three.js is another one. Look at how it calls C++, and adapt scripts/vendor.mts: '+text)
  unpacker=unpacker.replace(text,()=>code)
}
await writeFile(path.join(destination,'basis/basis_transcoder.js'),'// Changed for RATIKKA by scripts/vendor.mts: no function is made out of text.\n'+unpacker)
console.log('Prepared',modules.size,'offline Three.js files')
