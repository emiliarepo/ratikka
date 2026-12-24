import type {Display} from './gpu/display.js'

const wait=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))
/** What `work` gives, but at the earliest after a moment for the page, and nothing if it takes longer than `ms`. */
async function within<T>(work:Promise<T>,ms:number){
  let timer:ReturnType<typeof setTimeout>|undefined
  const late=new Promise<undefined>(resolve=>{timer=setTimeout(()=>{resolve(undefined)},Math.max(20,ms))})
  try{return (await Promise.race([Promise.all([work,wait(20)]),late]))?.[0]}
  finally{clearTimeout(timer)}
}

/** Milliseconds for which a computer waits for its shaders. Without a wait it would build them one after the other,
 * and the page would stand still for longer than this. */
export const COMPUTER=30000

/** Behind a loading cover, order all shaders at once and draw until no shape is left out for want of one, or a player would
 * see an empty platform fill with people. The graphics card can also be seconds behind when much is new, and the picture
 * would stand still for that long. A ride without its own vehicle hangs in the air, so that one gets until `longest`. */
export async function untilWhole(display:Pick<Display,'missed'|'missedOwn'|'drawn'|'together'>,draw:()=>void,patience=8000,longest=Math.max(20000,patience),now=()=>performance.now()){
  const end=now()+patience,last=now()+longest
  let more:boolean|undefined
  do more=await within(display.together(draw),last-now())
  while((more!==false||display.missed)&&now()<end||display.missedOwn&&now()<last)
  await within(display.drawn(),end-now())
}
