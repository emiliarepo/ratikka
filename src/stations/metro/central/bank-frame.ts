import type {Point} from '../../parts/platforms/frame.js'

// The centreline is the average of OSM ways 1113147176 and 1113147178,
// projected to the city's grid. Rise uses the existing packed decks, not
// guessed heights from the passenger map.
export const centralBankFoot=[-342.92,-22,-58.664] as const
export const centralBankHead=[-305.017,-4.2,-60.418] as const
const dx=centralBankHead[0]-centralBankFoot[0],dz=centralBankHead[2]-centralBankFoot[2]
export const centralBankRun=Math.hypot(dx,dz)
export const centralBankAxis=[dx/centralBankRun,dz/centralBankRun] as const
const [tx,tz]=centralBankAxis
export const centralBankWorld=([s,y,d]:Point):Point=>
  [centralBankFoot[0]+s*tx-d*tz,centralBankFoot[1]+y,centralBankFoot[2]+s*tz+d*tx]
export function centralBankLocal([x,y,z]:Point):Point{
  const a=x-centralBankFoot[0],b=z-centralBankFoot[2]
  return [a*tx+b*tz,y-centralBankFoot[1],-a*tz+b*tx]
}
/** Distance along the bank to the street-grid line x, d metres beside its centreline. */
export const centralBankAt=(x:number,d:number)=>(x-centralBankFoot[0]+d*tz)/tx
