/** Large city bundles inflate to several times their download size. On a
 * touch device, keep only one fetch/verify/inflate/parse pipeline in flight,
 * and let the loading screen paint between them. Small assets stay parallel. */
export function queueMobileStartup(mobile:boolean,paint:()=>Promise<unknown>){
  let tail=Promise.resolve()
  return <T>(load:()=>Promise<T>):Promise<T>=>{
    if(!mobile)return load()
    const result=tail.then(load)
    tail=result.then(()=>paint(),()=>{}).then(()=>{},()=>{})
    return result
  }
}

/** Milliseconds of work between two pauses. Hundreds of steps take less than one, and the pause after each could take fifty. */
const WORK=16

/** One shared build. While the planner owns the screen, leave a quiet interval
 * after each gesture or transition and give input a frame between factories.
 * Ride releases the wait, including when a finger is still down. */
export function plannerSteps(launch:Promise<void>,visible:()=>boolean){
  const events=new AbortController()
  let last=performance.now(),rested=-Infinity,released=false
  const fingers=new Set<number>()
  const activity=(event:Event)=>{
    last=performance.now()
    if(event instanceof PointerEvent){
      if(event.type==='pointerdown')fingers.add(event.pointerId)
      else fingers.delete(event.pointerId)
    }
  }
  for(const name of ['pointerdown','pointerup','pointercancel','touchmove','wheel','scroll','keydown','keyup','click','animationend','transitionend'])
    document.addEventListener(name,activity,{capture:true,passive:true,signal:events.signal})
  let wake:(()=>void)|undefined
  void launch.then(()=>{
    released=true
    events.abort()
    wake?.()
  })
  return async()=>{
    if(performance.now()-rested<WORK&&last<rested&&visible()&&!document.hidden&&!fingers.size)return
    while(!released){
      await new Promise<void>(resolve=>{
        const resume=()=>{wake=undefined;resolve()}
        // A frame callback can run before a queued touch is delivered.
        if(typeof requestIdleCallback==='function'){
          const id=requestIdleCallback(resume)
          wake=()=>{cancelIdleCallback(id);resolve()}
        }else{
          const frame=requestAnimationFrame(resume)
          wake=()=>{cancelAnimationFrame(frame);resolve()}
        }
      })
      if(released)return
      if(!visible()||document.hidden||fingers.size||document.getAnimations().some(a=>a.playState==='running')){
        last=performance.now()
        continue
      }
      if(performance.now()-last>=400){
        rested=performance.now()
        return
      }
    }
  }
}
