import {lengths,x54Bogies} from '../vehicles/saloon/layout.js'
import {isTrain,type TrainStock} from '../vehicles/train-type.js'
import type {Stock} from '../vehicles/stock.js'
import {valmetSpec} from '../vehicles/valmet/spec.js'
import {x34Spec} from '../vehicles/x34/spec.js'
import {sparakoffSpec} from '../vehicles/sparakoff/spec.js'
import type {Drive} from './traction.js'

const even=(at:readonly number[],driven=at.map(()=>true),bears=at.map(()=>1/at.length))=>({bogies:[...at].sort((a,b)=>b-a),driven,bears})
/** Rated watts for each kilogram of an empty car. Trains without a figure of their own have what the Sm5 has. */
const rated=({powerKW,massKg}:{powerKW:number;massKg:number})=>powerKW*1000/massKg
const trainPower:Partial<Record<TrainStock,number>>={sm2:620/76.5,sm4:1200/114}

/** The new trams have three-phase motors on every wheel, and a control that remembers where the grip ended.
 *  No maker or operator has published how hard they pull or how soon they answer, so that is an estimate from cars like them. */
const modern={power:10.6,pull:1.22,brake:1.35,delay:.14,ease:1.35,lever:1,lets:.6,takes:.5,forgets:.03,discs:1.04,magnets:.82}
/** The old ones have motors in the two end bogies. The middle ones only roll.
 *  Their brake follows the tests of the accident report B2/2008R, see docs/vehicles.md. */
const old={power:rated(valmetSpec),pull:1.3,brake:1.95,delay:.1,ease:4,lever:1.6,lets:.45,takes:.5,forgets:.14,discs:.6,magnets:1.15}
const valmet:Drive={...old,...even(valmetSpec.bogies,[true,false,false,true],[.29,.21,.21,.29])}
const x34:Drive={...modern,power:rated(x34Spec),...even(x34Spec.bogies)}
const x54:Drive={...modern,...even(x54Bogies(lengths))}
/** Nothing is known of the pub tram's drive, so it keeps the softest guess: motors in both bogies and an even brake. */
const sparakoff:Drive={...old,power:10.6,pull:1.22,brake:1.35,ease:1.8,lever:1,...even(sparakoffSpec.bogies)}
/** All that matters of a train is that its many wheels share the work. */
const train:Drive={...modern,delay:.3,ease:1.11,discs:1,...even([36,12,-12,-36])}

/** How the tram or train that somebody drives pulls and brakes. */
export const driveOf=(stock:Stock):Drive=>isTrain(stock)?{...train,power:trainPower[stock]??2000/132}:
  stock==='valmet'?valmet:stock==='x34'?x34:stock==='sparakoff'?sparakoff:x54
