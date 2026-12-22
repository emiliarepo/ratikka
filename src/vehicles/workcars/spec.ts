import {bodySections} from '../../travel/duties.js'
import type {Route,Section} from '../../core/route.js'
import type {WorkStock} from '../stock.js'

interface Spec {
  /** Distances between the points that follow the track. */
  chords:readonly number[]
  /** Room each section needs in traffic, with its brush. */
  lengths:readonly number[]
  width:number
}
// Metres. Sources and estimates are listed in docs/vehicles.md.
export const workSpecs:Readonly<Record<WorkStock,Spec>>={
  sf50:{chords:[6.4],lengths:[18.2],width:2.2},
  harja:{chords:[2.2],lengths:[10],width:2.1},
  ananas:{chords:[6.4,6.4],lengths:[10.06,10.06],width:2.3},
}
/** From the middle of a chord to the middle of its Ananas section. */
const HANG=1.83

export function workSections(route:Route,s:number,stock:WorkStock,flip?:boolean):Section[]{
  const parts=bodySections(route,s,workSpecs[stock].chords,flip)
  if(stock==='ananas')for(const [i,p] of parts.entries()){
    const d=i?HANG:-HANG
    p.x+=Math.sin(p.yaw)*Math.cos(p.pitch)*d
    p.y-=Math.sin(p.pitch)*d
    p.z+=Math.cos(p.yaw)*Math.cos(p.pitch)*d
  }
  return parts
}
