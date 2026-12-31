import {Scene,type Mesh,type PerspectiveCamera} from 'three'
import type {Node} from 'three/webgpu'
import type {Display} from '../gpu/display.js'
import {number} from '../gpu/nodes.js'
import {numberPicture,pictureNode} from '../gpu/passes.js'
import {inScene} from './later.js'

/** Somebody whose limbs move by themselves. */
interface Mover {from:Mesh;mesh:Mesh;passed():void}
const all=new Set<Mover>()
/** The table of moving boxes knows how a person walks, and not how a leg swings: legs were drawn double. `mesh` has the shape of `from`, and its colour is
 * how far each point lies from where it was in the last picture, seen from the eye, with the metres to it. `passed` is called after each picture. */
export function limbsMove(from:Mesh,mesh:Mesh,passed:()=>void){
  const entry={from,mesh,passed}
  Object.assign(mesh,{matrixAutoUpdate:false,matrixWorldAutoUpdate:false,frustumCulled:false,visible:false})
  all.add(entry)
  from.geometry.addEventListener('dispose',()=>{
    all.delete(entry)
    mesh.removeFromParent()
  })
}

export interface Limbs {map:ReturnType<typeof pictureNode>;/** 1 when somebody is near. */some:Node<'float'>}
/** Draws them at the size of the city, with the same turned lens. */
export function createLimbs(){
  const picture=numberPicture({depthBuffer:true}),scene=new Scene(),some=number(),map=pictureNode(picture.texture)
  return {
    map,some,
    draw(display:Display,city:Scene,camera:PerspectiveCamera){
      let near=0
      for(const {from,mesh} of all){
        mesh.visible=from.visible&&inScene(from,city)
        if(!mesh.visible)continue
        near++
        if(mesh.parent!==scene)scene.add(mesh)
        mesh.matrixWorld.copy(from.matrixWorld)
      }
      some.value=near?1:0
      if(near){
        const alpha=display.getClearAlpha()
        display.setClearAlpha(0)
        display.setRenderTarget(picture)
        try{display.render(scene,camera)}
        finally{display.setClearAlpha(alpha)}
      }
      // Several meshes share the poses of one crowd.
      for(const passed of new Set([...all].map(one=>one.passed)))passed()
    },
    resize(w:number,h:number){picture.setSize(w,h)},
    dispose(){picture.dispose()}
  }
}
