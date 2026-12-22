import {derivedStreets} from '../../web/stations/metro/itakeskus/street-faces.js'
import {itisProofFoot} from '../../web/stations/metro/itakeskus/street-proof.js'
import type {Point} from '../../web/stations/parts/platforms/frame.js'

export const streetTie={at:derivedStreets.A[0],packedY:10.493}
const step=.075
export function advanceItisProof(from:Point,x:number,z:number):Point|undefined{
  const d=Math.hypot(x-from[0],z-from[2])
  let y=itisProofFoot(from)
  if(y===undefined||!Number.isFinite(d)||d>1.3)return
  const n=Math.max(1,Math.ceil(d/step))
  for(let i=1;i<=n;i++){
    const t=i/n,h=itisProofFoot([from[0]+(x-from[0])*t,y,from[2]+(z-from[2])*t])
    if(h===undefined||Math.abs(h-y)>Math.max(.00002,.19*d/n))return
    y=h
  }
  return [x,y,z]
}
