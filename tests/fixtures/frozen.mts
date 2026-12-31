import {Matrix4,type Object3D} from 'three'

interface Place {matrix:Matrix4;set:Matrix4}
const setTo=(o:Object3D)=>new Matrix4().compose(o.position,o.quaternion,o.scale)
/** Freezes a model as `freezeStatic` in scene/city.ts does it: once, before anybody has seen it. The answer lists everything below it that was given
 * another place since, while its matrix stayed: it is drawn where it was at first. Whoever moves something there writes its matrix as well. */
export function frozen(root:Object3D){
  root.updateMatrixWorld(true)
  const seen=new Map<Object3D,Place>()
  root.traverse(o=>{
    o.matrixAutoUpdate=false
    seen.set(o,{matrix:o.matrix.clone(),set:setTo(o)})
  })
  return ()=>stuck(root,seen)
}
function stuck(root:Object3D,seen:ReadonlyMap<Object3D,Place>){
  const found:string[]=[]
  root.traverse(o=>{
    const was=seen.get(o)
    if(was&&!o.matrixAutoUpdate&&!setTo(o).equals(was.set)&&o.matrix.equals(was.matrix))found.push(o.name||o.type)
  })
  return found
}
