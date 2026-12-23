/** Settles once pictures have come steadily for a while, so that heavy work can
 * start without adding to what the first ones need. A device that never gets
 * there still goes on after `most` milliseconds. */
export function calm({least=4000,quiet=1500,gap=120,most=20000}={},next:(step:(now:number)=>void)=>unknown=requestAnimationFrame){
  return new Promise<void>(resolve=>{
    let began:number|undefined,last=0,since=0
    next(function step(now){
      if(began===undefined)began=since=now
      else if(now-last>gap)since=now
      last=now
      if(now-began>=most||now-began>=least&&now-since>=quiet)resolve()
      else next(step)
    })
  })
}
