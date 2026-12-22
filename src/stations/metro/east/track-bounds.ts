import type {Direction} from '../../tunnel/alignment.js'

/** One shared hand-off, not two overlapping sets of ballast and sleepers.
 * The older Kulosaari mesh still owns its surveyed cut and bridge. */
export function eastTrackOwnership(d:Pick<Direction,'id'|'corridorSections'|'bridge'>){
  const sections=d.corridorSections
  if(!sections?.length)return
  const from=sections[0].fromS,to=sections.at(-1)!.toS
  if(!d.bridge)throw Error('Missing preserved Kulosaari bridge ownership')
  const a=d.id?from:Math.max(from,d.bridge[1])
  const b=d.id?Math.min(to,d.bridge[0]):to
  if(b-a<150)throw Error('No nonoverlapping eastern track scene')
  return {a,b,joining:d.id?b:a}
}

/** Split the reviewed eastern source only after the actual legacy handoff. */
export function eastRailDrawPlan(directions:readonly Direction[]){
  return directions.flatMap(d=>{
    const own=eastTrackOwnership(d)
    if(!own||!d.corridorSections)throw Error('Cannot draw unreviewed east tracks')
    return d.corridorSections.flatMap(s=>{
      const lo=Math.max(s.fromS,own.a),hi=Math.min(s.toS,own.b)
      if(lo>=hi)return []
      const n=Math.ceil((hi-lo)/60)
      return Array.from({length:n},(_,i)=>({direction:d.id,d,s,
        a:lo+(hi-lo)*i/n,b:i===n-1?hi:lo+(hi-lo)*(i+1)/n}))
    })
  })
}
