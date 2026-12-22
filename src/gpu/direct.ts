import type {PerspectiveCamera,Scene} from 'three'
import type {Display} from './display.js'

/** Draw straight to the screen. This stands in for src/optics until its passes
 * are ported, with the same interface and `supported` off. */
export function createDirect(display:Display,scene:Scene,camera:PerspectiveCamera){
  const render=(_ctx:unknown,_quality=2,_blur=false)=>display.render(scene,camera)
  return {supported:false,render,warmStreet(_quality:number){},resize(){},release(){},dispose(){}}
}
