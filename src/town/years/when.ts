import {finite} from '../../core/rc.js'

/** What of a house says when it was built. */
export interface Dated {id:string;year?:unknown;register?:unknown}
/** A house as a place with a size in cubic metres. */
export interface Site {x:number;z:number;size:number;year:number|undefined}

/** The regional register has this year for 2,348 houses, and the years beside it for one each. There it means that nobody knows. */
const UNKNOWN=1900
/** Metres within which a house without a year goes with another one, and how large the other one has to be. */
export const NEAR=150,LARGE=300
/** The year of everything where nobody around has one, as half of the houses of the city are older. */
export const USUAL=1985

/** The year that the city or the region gives for a house. */
export function yearOf({year,register}:Dated){
  if(finite(year)&&year>0)return year
  const known:unknown=Array.isArray(register)?register[0]:undefined
  return finite(known)&&known>0&&known!==UNKNOWN?known:undefined
}

/** When each of these houses goes. One without a year goes with the nearest large one that has a year, so that a shed never outlives its block. */
export function yearsFor(sites:readonly Site[],around:readonly Site[]=sites):number[]{
  const large=around.filter((s):s is Site&{year:number}=>s.year!==undefined&&s.size>=LARGE)
  return sites.map(({x,z,year})=>{
    if(year!==undefined)return year
    let best=NEAR,found=USUAL
    for(const s of large){
      const d=Math.hypot(s.x-x,s.z-z)
      if(d<best){best=d;found=s.year}
    }
    return found
  })
}
