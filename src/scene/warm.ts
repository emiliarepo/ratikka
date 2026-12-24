import type {Scene} from 'three'
import type {Display} from '../render/gpu/display.js'

/** Build the shaders of what the first picture shows, behind the loading cover.
 * Three does this in small steps and lets the page breathe between them.
 * `again` has the reflections drawn anew. */
export function createWarmup(display:Display,scene:Scene,again:()=>void,coarse:()=>boolean){
  let done=false
  /** Run a whole frame, but only collect what one of its views of the city would
   * draw. The list has to be taken at that moment: right after it, rooms that are
   * far away show again and Three would put all of them on the graphics card. */
  function collect(view:number,frame:()=>void){
    const {render}=display
    let seen=0,ready:Promise<void>|undefined
    again()
    display.render=(root,eye)=>{
      if(root===scene){if(seen++===view)ready=display.compileAsync(root,eye)}
      // This picture shows the same materials.
      else if(root.name!=='Rainlight')render.call(display,root,eye)
    }
    try{frame()}finally{display.render=render}
    return ready
  }
  return async function warm(menu:boolean,frame:()=>void){
    if(document.hidden||menu||done&&!coarse())return
    const target=display.getRenderTarget()
    // Mirrors look other ways than the eye does. Three can prepare one view at a time.
    let view=0
    const next=()=>display.alone(async()=>{
      const ready=collect(view++,frame)
      await ready
      return !!ready
    })
    try{while(await next()&&!document.hidden)await display.caughtUp()}
    finally{
      // Three leaves the target of the last shader in place when it is done.
      display.setRenderTarget(target)
      again()
    }
    done=true
  }
}
