import {flightFrame} from '../../parts/access/passage.js'

// The centreline is the average of OSM ways 1113147176 and 1113147178,
// projected to the city's grid. Rise uses the existing packed decks, not
// guessed heights from the passenger map.
export const centralBankFoot=[-342.92,-22,-58.664] as const
export const centralBankHead=[-305.017,-4.2,-60.418] as const
const flight=flightFrame(centralBankFoot,centralBankHead)
const {tx,tz}=flight
export const centralBankAxis=[tx,tz] as const
export const {run:centralBankRun,world:centralBankWorld,local:centralBankLocal}=flight
/** Distance along the bank to the street-grid line x, d metres beside its centreline. */
export const centralBankAt=(x:number,d:number)=>(x-centralBankFoot[0]+d*tz)/tx
