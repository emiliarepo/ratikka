import type {Display} from './gpu/display.js'

/** A shape is left out while its shader is being built ahead. Behind a loading cover, draw
 * until nothing is, or a player would see an empty platform fill with people. The graphics card
 * can also be seconds behind when much is new, and the picture would stand still for that long.
 * A ride without its own vehicle hangs in the air, so that one gets until `longest`. */
export async function untilWhole(display:Pick<Display,'missed'|'missedOwn'|'drawn'>,draw:()=>void,patience=8000,longest=20000,now=()=>performance.now()){
  const end=now()+patience,last=now()+longest,wait=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))
  for(;display.missed&&now()<end||display.missedOwn&&now()<last;draw())await wait(20)
  await Promise.race([display.drawn(),wait(Math.max(0,end-now()))])
}
