import type {ResolveHook} from 'node:module'

// Standalone web exports have an import map, not a Node package or dependencies.
let root:string|undefined
let three:string|undefined

export function initialize(data:unknown):void{
  if(typeof data!=='object'||data===null||!('root' in data)||!('three' in data)||
      typeof data.root!=='string'||typeof data.three!=='string')
    throw new TypeError('Expected web root and Three.js module URLs')
  root=data.root
  three=data.three
}

export const resolve:ResolveHook=async(specifier,context,next)=>{
  if(root&&three&&specifier==='three'&&context.parentURL?.startsWith(root))
    return {url:three,shortCircuit:true}
  const result=await next(specifier,context)
  if(root&&result.url.startsWith(root)&&result.url.endsWith('.js'))result.format='module'
  return result
}
