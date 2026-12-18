import type {Group,Object3D,Scene,WebGLRenderer} from 'three'

/** Stamp the existing room and service objects onto one native Stage frame.
 * Original scene ownership, draw order and clipping settings are restored
 * even when shared walk rejects the frame or there is a render failure. */
export function drawMetroInNativeStage(display:Pick<WebGLRenderer,'localClippingEnabled'>,scene:Scene,
    host:Group,objects:readonly Object3D[],draw:()=>boolean){
  const saved=objects.map(obj=>({obj,parent:obj.parent,index:obj.parent?.children.indexOf(obj)??-1}))
  const clipping=display.localClippingEnabled
  try{
    host.add(...objects)
    scene.add(host)
    display.localClippingEnabled=true
    return draw()
  }finally{
    display.localClippingEnabled=clipping
    host.removeFromParent()
    for(const {obj,parent,index} of [...saved].sort((a,b)=>a.index-b.index)){
      obj.removeFromParent()
      if(!parent)continue
      parent.add(obj)
      parent.children.pop()
      parent.children.splice(index,0,obj)
    }
  }
}
