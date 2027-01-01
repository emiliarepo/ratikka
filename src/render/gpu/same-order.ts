interface Shared {nodeUniform:{name:string;type:string;node:{id:number}}}
interface Group {bindings:readonly {isNodeUniformsGroup?:boolean;uniforms?:Shared[]}[]}
export interface Books {getSharedBindGroup(group:Group,context?:object|null):Group}

/** Three names what has no name of its own after its place in the shader. */
const unnamed=/^nodeUniform\d+$/
/** What has a name comes last, by that name. The rest goes by its kind, and by age among its kind. */
const key=({nodeUniform:{name,type}}:Shared)=>unnamed.test(name)?' '+type:name
const order=(a:Shared,b:Shared)=>{
  const p=key(a),q=key(b)
  return p===q?a.nodeUniform.node.id-b.nodeUniform.node.id:p<q?-1:1
}

/** All shaders share one block of numbers, which Three lists by age. It makes those of the camera when a shader first asks for
 * them, so a ride on another line listed the same numbers in another order, and the browser had to build almost every shader
 * again. Here the order does not depend on what was drawn first. */
export function sameOrder(books:Books){
  const share=books.getSharedBindGroup
  books.getSharedBindGroup=(group,context)=>{
    // It sorts the list itself to find out whether it has such a block.
    const shared=share.call(books,group,context)
    for(const {bindings} of shared===group?[group]:[group,shared])for(const part of bindings)if(part.isNodeUniformsGroup)part.uniforms?.sort(order)
    return shared
  }
}
