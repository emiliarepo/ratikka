/**
 * Everybody who could never leave, among `a` and those `a` waits for, if all
 * stayed where they are and left one after the other. Nothing if `a` can leave.
 * `blockers` says who stands in somebody's way.
 *
 * Take away everybody with a clear way, then those who had only waited for them,
 * and so on. Whoever is left waits in a circle or behind one.
 */
export function stranded<T>(a:T,blockers:(b:T)=>readonly T[]):ReadonlySet<T>|undefined{
  const waits=new Map<T,readonly T[]>(),queue=[a]
  for(const b of queue){
    if(waits.has(b))continue
    const on=blockers(b)
    waits.set(b,on)
    queue.push(...on)
  }
  for(let found=true;found;){
    found=false
    for(const [b,on] of waits)if(!on.some(c=>waits.has(c))){
      waits.delete(b)
      found=true
    }
  }
  return waits.has(a)?new Set(waits.keys()):undefined
}
