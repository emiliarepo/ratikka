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
// Three gives shader nodes the numbers 0 to 31 as getters, on an object that others already inherit from. Safari then
// stores every list of the page in a slower form, which keeps its longest size for good even when it is emptied.
// The same getters do no harm when the class has them before anything inherits from it.
const nodes=path.join(destination,'build/three.nodes.js')
let shaders=await readFile(nodes,'utf8')
const swap=(text:string,code:string)=>{
  if(shaders.split(text).length!==2)
    throw Error('The shader nodes of this Three.js are others. Look at where they get numbered getters, and adapt scripts/vendor.mts: '+text)
  shaders=shaders.replace(text,()=>code)
}
const made='const NodeChaining = Object.create( Object.getPrototypeOf( Node.prototype ) );\n'
const linked='Object.setPrototypeOf( Node.prototype, NodeChaining );\n'
swap(made,'')
swap(linked,'')
swap('Object.defineProperties( NodeChaining, proto );\n',`// Changed for RATIKKA by scripts/vendor.mts: the numbers are on Node.prototype.
const named = { ...proto };
for ( let i = 0; i < 32; i ++ ) delete named[ i ];
Object.defineProperties( NodeChaining, named );
`)
const start=shaders.indexOf('class Node extends EventDispatcher {'),end=shaders.indexOf('\n}\n',start)+3
if(start<0||end<3)throw Error('This Three.js has no class Node where scripts/vendor.mts looks for it')
shaders=shaders.slice(0,end)+`
// Changed for RATIKKA by scripts/vendor.mts: before anything inherits from Node, see there.
${made}${linked}for ( let i = 0; i < 32; i ++ ) Object.defineProperty( Node.prototype, i, {
	get() { return proto[ i ].get.call( this ); },
	set( value ) { proto[ i ].set.call( this, value ); }
} );
`+shaders.slice(end)
await writeFile(nodes,shaders)

const gpu=path.join(destination,'build/three.webgpu.js')
let programs=await readFile(gpu,'utf8')
// Use short names at generation time. Rewriting the whole shader after
// building it would keep a second copy just as the compiler needs room.
for(const [long,short] of [['nodeVar','rV'],['nodeConst','rC'],['nodeUniform','rU']] as const){
  const token="'"+long+"'"
  if(programs.split(token).length!==2)throw Error('Check automatic shader names in this Three.js: '+long)
  programs=programs.replace(token,"( this.renderer.limitedMemory && this.renderer.backend.isWebGPUBackend ? '"+short+"' : "+token+" )")
}
await writeFile(gpu,programs)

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
