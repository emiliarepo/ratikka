import type {Display} from './gpu/display.js'

const wait=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))
/** What `work` gives, but at the earliest after a moment for the page, and nothing if it is `late` first. */
async function within<T>(work:Promise<T>,late:()=>boolean){
  let result:T|undefined,done=false
  const job=Promise.all([work,wait(20)]).then(([given])=>{result=given;done=true})
  do await Promise.race([job,wait(100)])
  while(!done&&!late())
  return result
}

/** Milliseconds for which a page that orders all its shaders at once waits for them. Without a wait it would build them one after the other,
 * and the page would stand still for longer than this. */
export const COMPUTER=30000
/** Milliseconds without any news of a shader, after which the rest is taken to be lost. */
const QUIET=8000

/** Behind a loading cover, order all shaders at once and draw until no shape is left out for want of one, or a player would
 * see an empty platform fill with people. The graphics card can also be seconds behind when much is new, and the picture
 * would stand still for that long. A ride without its own vehicle hangs in the air, so that one gets until `longest`.
 * One lost shader must not hold every journey up, so the wait also ends when nothing is ordered and nothing arrives. */
export async function untilWhole(display:Pick<Display,'missed'|'missedOwn'|'progress'|'drawn'|'together'>,draw:()=>void,patience=8000,longest=20000,now=()=>performance.now()){
  const start=now()
  let heard=start,{progress}=display,least=Infinity
  /** Is there a reason to go on waiting for shaders? */
  const hopeless=()=>{
    if(display.progress!==progress||display.missed<least){
      ({progress}=display)
      least=Math.min(least,display.missed)
      heard=now()
    }
    return now()-heard>=QUIET||now()-start>=patience
  }
  let more:boolean|undefined
  do more=await within(display.together(draw),hopeless)
  while((more!==false||display.missed)&&!hopeless()||display.missedOwn&&now()-start<longest)
  await within(display.drawn(),()=>now()-start>=patience)
}
