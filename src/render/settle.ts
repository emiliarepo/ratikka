/** On a phone a shader that is still being built leaves a hole. When the player's own vehicle changes, or
 * its inside is shown for the first time, the last picture stays until the new one is ready.
 * `ready` has to end by itself, or the game would stand still for ever. */
export function createSettle(ready:()=>Promise<void>){
  let last:readonly unknown[]=[],busy=false
  return {
    /** Whether the last picture has to stay. */
    get busy(){return busy},
    /** What the player rides in now, and what else decides how it looks. Behind a loading picture, `covered`,
     * everything is made ready anyway. Says whether the last picture has to stay. */
    look(covered:boolean,...now:readonly unknown[]){
      const same=now.length===last.length&&now.every((part,i)=>part===last[i])
      last=now
      if(same||covered)return busy
      busy=true
      void ready().catch(error=>console.warn('Vehicle shown before it was ready',error)).finally(()=>{busy=false})
      return busy
    },
  }
}
