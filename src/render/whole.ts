import type {Display} from './gpu/display.js'

/** A shape is left out while its shader is being built ahead. Behind a loading cover, draw
 * until nothing is, or a player would see an empty platform fill with people. The graphics card
 * can also be seconds behind when much is new, and the picture would stand still for that long. */
export async function untilWhole(display:Pick<Display,'missed'|'drawn'|'caughtUp'>,draw:()=>void,patience=8000,now=()=>performance.now()){
  const end=now()+patience,wait=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))
  for(;display.missed&&now()<end;draw()){
    await wait(20)
    await display.caughtUp(end-now())
  }
  await Promise.race([display.drawn(),wait(Math.max(0,end-now()))])
}
