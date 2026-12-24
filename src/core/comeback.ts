// A graphics card that is gone does not come back to the same page. The page
// starts again by itself and goes on where the player was, but not in a circle.
const slot='ratikka.v1.comeback'
const WAIT=60_000
export type Scene='journey'|'paused'|'menu'
type Store=Pick<Storage,'getItem'|'setItem'>

export function createComeback(store:Store|undefined,now=()=>Date.now()){
  const read=():{at:number;to?:Scene}=>{
    try{return JSON.parse(store?.getItem(slot)??'null') as {at:number;to?:Scene}|null??{at:-Infinity}}catch{return {at:-Infinity}}
  }
  const write=(note:{at:number;to?:Scene})=>{try{store?.setItem(slot,JSON.stringify(note));return !!store}catch{return false}}
  return {
    /** May the page start again by itself now? At most once a minute, and only
     * if the next page can read what this one was doing. If this tab has lost its
     * graphics before, `change` may choose others, and then there is no need to wait. */
    leave(to:Scene,change=()=>false){
      const {at}=read(),gap=now()-at
      const changed=Number.isFinite(at)&&change()
      return (changed||!(gap>=0&&gap<WAIT))&&write({at:now(),to})
    },
    /** What the page before this one was doing. Only its first reader learns it. */
    arrive(){
      const {at,to}=read()
      if(to)write({at})
      return to
    },
  }
}
