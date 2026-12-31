import * as real from 'three/tsl'
import {register} from 'node:module'
import {pathToFileURL} from 'node:url'

/* A file of the game that is asked for with `?flat` gets the flat shading language, and so does everything it loads. The same file without that is
 * the ordinary one, so both can stand side by side. */
const tsl=new URL('./tsl.mjs',import.meta.url).href,names=Object.keys(real).filter(name=>name!=='default')
const own=`import {all as flat_} from ${JSON.stringify(tsl)}\n${names.map(name=>`export const ${name}=flat_[${JSON.stringify(name)}]`).join('\n')}`
const hook=`
const own=${JSON.stringify(own)},flat='flat:tsl'
export async function resolve(name,context,next){
  if(name.startsWith('file:')&&context.parentURL===flat)return {url:name,shortCircuit:true}
  if(!context.parentURL?.endsWith('?flat'))return next(name,context)
  if(name==='three/tsl')return {url:flat,format:'module',shortCircuit:true}
  const found=await next(name,context)
  return name.startsWith('.')?{...found,url:found.url+'?flat'}:found
}
export const load=(url,context,next)=>url===flat?{format:'module',source:own,shortCircuit:true}:next(url,context)`
register(`data:text/javascript,${encodeURIComponent(hook)}`,pathToFileURL('./'))
/** Loads a file of the game, named from `web/`, for flat pictures. */
export const flat=<T,>(file:string)=>import(`${new URL(`../../web/${file}`,import.meta.url).href}?flat`) as Promise<T>
