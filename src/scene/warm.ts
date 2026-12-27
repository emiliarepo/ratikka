import type {Scene} from 'three'
import type {Display} from '../render/gpu/display.js'

/** Build the shaders of what the first picture of a journey shows on a phone, behind the loading cover.
 * Three does this in small steps and lets the page breathe between them.
 * `again` has the reflections drawn anew. */
export function createWarmup(display:Display,scene:Scene,again:()=>void){
  /** Run a whole frame, but only collect what one of its views of the city would
   * draw. The list has to be taken at that moment: right after it, rooms that are
   * far away show again and Three would put all of them on the graphics card. */
  function collect(view:number,frame:()=>void,note:(step:string)=>void){
    const {render}=display
    let seen=0,ready:Promise<void>|undefined
    again()
    display.render=(root,eye)=>{
      if(root===scene){
        if(seen++!==view)return
        const batch='shader view '+(view+1)
        note(batch+' start')
        // Three reports work items, several of which can share a pipeline.
        ready=display.compileAsync(root,eye,null,({loaded,total})=>{
          if(loaded===1||loaded===Math.ceil(total/2)||loaded===total-1)
            note(`${batch} ${total-loaded}/${total} left`)
        }).then(()=>note(batch+' done'))
      }
      // This picture shows the same materials.
      else if(root.name!=='Rainlight')render.call(display,root,eye)
    }
    try{frame()}finally{display.render=render}
    return ready
  }
  return async function warm(frame:()=>void,note:(step:string)=>void=()=>{}){
    if(document.hidden)return
    const pause=Number(new URLSearchParams(location.search).get('pauseview'))
    if(display.limitedMemory&&(pause===2||pause===4||pause===6)){
      note('waiting '+pause+' s before the first view')
      await new Promise(resolve=>setTimeout(resolve,pause*1000))
    }
    const target=display.getRenderTarget()
    // Mirrors look other ways than the eye does. Three can prepare one view at a time.
    let view=0
    const next=()=>display.alone(async()=>{
      const ready=collect(view++,frame,note)
      await ready
      return !!ready
    })
    try{while(await next()&&!document.hidden);}
    finally{
      // Three leaves the target of the last shader in place when it is done.
      display.setRenderTarget(target)
      again()
    }
  }
}
