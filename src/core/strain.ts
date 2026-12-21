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
 * preferences, and yields to any of them they change afterwards. */
export function relievable<S extends object>(settings:S,relief:Partial<S>){
  const eased=new Set<PropertyKey>()
  return {
    view:new Proxy(settings,{get:(target,key)=>Reflect.get(eased.has(key)?relief:target,key)}),
    ease(){for(const key of Object.keys(relief))eased.add(key)},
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
