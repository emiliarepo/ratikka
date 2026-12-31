// Keep room to compute a heading beyond the last point of a 40 m route.
export const lookahead=36

/**
 * The track in front of a tram. Nobody can hold a tram back. It drives on to
 * the first driver who stands on its track.
 */
export interface Track<T>{
  /** Everybody who stands on the track, and how far ahead. */
  stands:ReadonlyMap<T,number>
  /** Where a driver's way out first meets the track, or Infinity. */
  meets(b:T):number
}
/**
 * Everybody who could never leave, among `a` and those `a` waits for, if all
 * stayed where they are and left one after the other. Nothing if `a` can leave.
 * `blockers` says who stands in somebody's way.
 *
 * Take away everybody with a clear way, then those who had only waited for them,
 * and so on. Whoever is left waits in a circle or behind one. The way is clear
 * if it meets no track between a tram and the first who stands in front of it.
 * The tram follows when that driver leaves, so they go after all others who can.
 */
export function stranded<T>(a:T,blockers:(b:T)=>readonly T[],tracks:readonly Track<T>[]=[]):ReadonlySet<T>|undefined{
  const waits=new Map<T,{on:readonly T[];met:[Track<T>,number][]}>(),queue=[a],taken=tracks.filter(t=>t.stands.size)
  for(const b of queue){
    if(waits.has(b))continue
    const on=blockers(b),met:[Track<T>,number][]=[]
    for(const t of taken){
      const d=t.meets(b)
      if(d===Infinity)continue
      met.push([t,d])
      queue.push(...t.stands.keys())
    }
    if(b===a&&!on.length&&!met.length)return
    waits.set(b,{on,met})
    queue.push(...on)
  }
  const first=(t:Track<T>)=>{
    let who:T|undefined,at=Infinity
    for(const [b,d] of t.stands)if(d<at&&waits.has(b)){who=b;at=d}
    return {who,at}
  }
  for(let found=true;found;){
    found=false
    let last:T|undefined
    const front=new Map(taken.map(t=>[t,first(t)]))
    for(const [b,{on,met}] of waits){
      if(on.some(c=>waits.has(c))||met.some(([t,d])=>{
        const {who,at}=front.get(t)!
        return who!==undefined&&d<at
      }))continue
      if([...front.values()].some(f=>f.who===b)){
        last??=b
        continue
      }
      waits.delete(b)
      found=true
    }
    if(!found&&last!==undefined){
      waits.delete(last)
      found=true
    }
  }
  return waits.has(a)?new Set(waits.keys()):undefined
}
/**
 * How near a driver on a track gets to its tram on their way off it, or nothing
 * if they do not drive towards it. `way` is how far the tram would go until it
 * touches them, at each metre from where they drive onto the track.
 *
 * Whoever stands on the track holds the tram. If their way then leads up to it,
 * neither can go on. So nobody drives onto the track unless the tram can still
 * stop before that place, and then the tram waits there until they are gone.
 */
export function headOn(way:readonly number[]):number|undefined{
  const nearest=Math.min(...way)
  return way.length&&nearest<way[0]-2?nearest:undefined
}
