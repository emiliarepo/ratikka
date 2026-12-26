import {sm2Interior,sm4Interior,sm5Interior,sm7Interior} from './commuter/interior.js'

/** Commuter train types. Route data only says that a commuter train runs. */
export type TrainStock='sm2'|'sm4'|'sm5'|'sm7'
export const trains={sm2:sm2Interior,sm4:sm4Interior,sm5:sm5Interior,sm7:sm7Interior}
export const trainNames:Record<TrainStock,string>={sm2:'Sm2',sm4:'Sm4',sm5:'Sm5',sm7:'Sm7'}
export const isTrain=(stock:unknown):stock is TrainStock=>stock==='sm2'||stock==='sm4'||stock==='sm5'||stock==='sm7'

// The Sm7 is replacing the Sm4 in stages. These lines have both since December 2026, and the last Sm2s in the rush.
const older=['sm4'] as const,mixed=['sm4','sm7','sm2'] as const,ring=['sm5'] as const
/** The types that run on a line, the usual one first. */
export const lineStocks=(line:string|undefined):readonly TrainStock[]=>line==='R'||line==='Z'?mixed:line==='D'||line==='T'?older:ring
/** The usual type of a line, for a train that says nothing about itself. */
export const trainStock=(line:string|undefined):TrainStock=>lineStocks(line)[0]
