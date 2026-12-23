import {realpathSync} from 'node:fs'
import {sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import type {ResolveHook} from 'node:module'

// Standalone web exports have an import map, not a Node package or dependencies.
let root:string|undefined
let three:string|undefined

export function initialize(data:unknown):void{
  if(typeof data!=='object'||data===null||!('root' in data)||!('three' in data)||
      typeof data.root!=='string'||typeof data.three!=='string')
    throw new TypeError('Expected web root and Three.js module URLs')
  root=pathToFileURL(realpathSync(new URL(data.root))+sep).href
  three=data.three
}

export const resolve:ResolveHook=async(specifier,context,next)=>{
  // `three/webgpu` and `three/tsl` lie beside it as three.webgpu.js and three.tsl.js.
  const mapped=!root||!three||!context.parentURL?.startsWith(root)?specifier:specifier==='three'?three:
    /^three\/(webgpu|tsl)$/.test(specifier)?new URL(specifier.replace('/','.')+'.js',three).href:specifier
  const result=await next(mapped,context)
  if(root&&result.url.startsWith(root)&&result.url.endsWith('.js'))result.format='module'
  return result
}
