import type {Scene} from 'three'
import type {Display} from '../gpu/display.js'

/** Build the shaders of what the first picture shows, behind the loading cover.
 * Three does this in small steps and lets the page breathe between them. */
export function createWarmup(display:Display,scene:Scene,coarse:()=>boolean){
  let done=false
  return async function warm(menu:boolean,frame:()=>void){
    if(document.hidden||menu||done&&!coarse())return
    // Run a whole frame, but only collect what it would draw. The list has to be
    // taken at that moment: right after it, rooms that are far away show again
    // and three would put all of them on the graphics card.
    const {render}=display,ready:Promise<void>[]=[]
    display.render=(root,eye)=>{
      if(root===scene)ready.push(display.compileAsync(root,eye))
      else render.call(display,root,eye)
    }
    try{frame()}finally{display.render=render}
    await Promise.all(ready)
    done=true
  }
}
