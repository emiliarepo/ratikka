// Resolve the game's import map without downloading another copy of Three.
let three
export function initialize(data) {
  three=data.three
}
export function resolve(specifier, context, next) {
  if(specifier==='three')return {shortCircuit:true,url:three}
  return next(specifier,context)
}
export async function load(url,context,next) {
  return next(url,url.endsWith('.js')?{...context,format:'module'}:context)
}
