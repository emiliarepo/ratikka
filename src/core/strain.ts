// A phone kills a page that asks for too much and says nothing about it. The
// only trace is a session that was in the foreground and never said goodbye.
const slot='ratikka.v1.unclean'
type Store=Pick<Storage,'getItem'|'setItem'|'removeItem'>

export function createStrain(store:Store|undefined){
  const attempt=<R>(use:()=>R)=>{try{return use()}catch{return undefined}}
  const crashes=Number(attempt(()=>store?.getItem(slot)))||0
  let failed=false
  return {
    /** Unclean ends in a row before this session, in this tab. */
    crashes,
    foreground(visible:boolean){
      if(failed)return
      attempt(()=>visible?store?.setItem(slot,String(crashes+1)):store?.removeItem(slot))
    },
    /** Remember a failure through the reload that answers it. */
    fail(){
      this.foreground(true)
      failed=true
    },
  }
}

/** Settings as the renderer sees them. Relief never reaches the player's own
 * preferences, and yields to any of them they change afterwards. Each step
 * replaces the one before, so one mishap does not cost the whole picture. */
export function relievable<S extends object>(settings:S,steps:readonly ((chosen:Readonly<S>)=>Partial<S>)[]){
  const eased=new Set<PropertyKey>()
  let relief:Partial<S>={},step=0
  return {
    view:new Proxy(settings,{get:(target,key)=>Reflect.get(eased.has(key)?relief:target,key)}),
    /** Take `times` further steps down, as far as they go. */
    ease(times=1){
      step=Math.min(steps.length,step+times)
      if(!step)return
      relief=steps[step-1](settings)
      for(const key of Object.keys(relief))eased.add(key)
    },
    choose(key:PropertyKey){eased.delete(key)},
    get eased(){return eased.size>0},
  }
}

/** Keep one bad frame from ending the game, but not a game that is broken. */
export function createFrameGuard(limit=120){
  let failures=0
  return {
    passed(){failures=0},
    /** True once nothing has worked for `limit` frames in a row. */
    failed:()=>++failures>=limit,
    first:()=>failures===1,
  }
}
