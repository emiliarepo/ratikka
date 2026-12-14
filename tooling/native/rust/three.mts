// Resolve the game's import map without downloading another copy of Three.
import type {LoadHook, ResolveHook} from 'node:module'

let three: string
export function initialize(data: {three: string}) {
  three=data.three
}
export const resolve: ResolveHook = (specifier, context, next) => {
  if(specifier==='three')return {shortCircuit:true,url:three}
  return next(specifier,context)
}
export const load: LoadHook = async (url,context,next) => {
  return next(url,url.endsWith('.js')?{...context,format:'module'}:context)
}
