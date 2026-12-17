import type {Direction} from '../bore/alignment.js'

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
