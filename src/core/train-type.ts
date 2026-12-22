import {sm5Interior,sm7Interior} from '../lahijuna/interior.js'

/** Commuter train types. Route data only says that a commuter train runs. */
export type TrainStock='sm5'|'sm7'
export const trains={sm5:sm5Interior,sm7:sm7Interior}
export const trainNames:Record<TrainStock,string>={sm5:'Sm5',sm7:'Sm7'}
export const isTrain=(stock:unknown):stock is TrainStock=>stock==='sm5'||stock==='sm7'

// The Sm7 is replacing the Sm4 in stages. These lines have it since December 2026.
// The T train runs it too, but one platform in the city data is still too short for it.
const sm7Lines=new Set(['R','Z','D'])
export const trainStock=(line:string|undefined):TrainStock=>sm7Lines.has(line??'')?'sm7':'sm5'
/** Metres over the couplers of the train on a route. */
export const trainLength=(route:{line?:string})=>trains[trainStock(route.line)].half*2
