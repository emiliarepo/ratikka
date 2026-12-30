/** On a phone, targets for a new size wait until the screen has kept it for so many milliseconds. A moving address bar
 * reports many sizes in a row, and each one would cost 45 MB of new targets while the old ones may still be in use. */
const QUIET=150

/** Says when a screen that changed has come to rest and the picture does not fit it. */
export function createFitting(size:()=>string,fits:()=>boolean){
  let seen='',since=0,waiting=false
  return {
    /** The browser reported a change. */
    moved(now:number){
      waiting=true
      since=now
      seen=size()
    },
    /** Ask before each frame. True once for each size at which the screen came to rest. */
    ready(now:number){
      if(!waiting)return false
      const next=size()
      if(next!==seen){
        seen=next
        since=now
      }
      if(now-since<QUIET)return false
      waiting=false
      return !fits()
    },
  }
}
