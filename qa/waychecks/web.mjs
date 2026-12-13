// A standalone web export has an import map, but no package.json or node_modules.
// Apply the same module semantics to the selected directory only.
let root,three
export function initialize(data){
  root=data.root
  three=data.three
}
export async function resolve(specifier,context,next){
  if(specifier==='three'&&context.parentURL?.startsWith(root))
    return {url:three,shortCircuit:true}
  const result=await next(specifier,context)
  if(result.url.startsWith(root)&&result.url.endsWith('.js'))result.format='module'
  return result
}
