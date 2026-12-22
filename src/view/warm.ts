import type {Camera,Scene} from 'three'
import type {Display} from '../gpu/display.js'

/** Build the shaders of what the first picture shows, behind the loading cover.
 * Three does this in small steps and lets the page breathe between them. */
export function createWarmup(display:Display,scene:Scene,camera:Camera,coarse:()=>boolean){
  let done=false
  return async function warm(menu:boolean,frame:()=>void){
    if(document.hidden||menu||done&&!coarse())return
    // Place everything first, so that the right things are in view. The scene is
    // not drawn, but small passes of their own, such as baked textures, are.
    const {render}=display
    display.render=(root,eye)=>{if(root!==scene)render.call(display,root,eye)}
    try{frame()}finally{display.render=render}
    await display.compileAsync(scene,camera)
    done=true
  }
}
