import type {Routes} from './route.js'
import type {Turns} from './duties.js'
import * as standard from '../interior/index.js'
import * as layout from '../interior/layout.js'
import * as valmet from '../valmet/interior.js'

export type Stock = 'x54'|'valmet'
export const valmetNumber=(n:number)=>Number.isInteger(n)&&n>=71&&n<=112
const artic={...standard,...layout}
export const interior=(stock?:Stock)=>stock==='valmet'?valmet:artic

// Availability is separate from route names on the map. Only enable pairs
// whose door positions have also been walked in the compiled city.
export function valmetLine(line:string|undefined):boolean{
  return line==='13'||line==='11'
}

export function supportsValmet(key:string,routes:Routes,turns?:Turns){
  const line=routes[key]?.line
  if(!line||!valmetLine(line))return false
  const keys=[line+'-0',line+'-1']
  return keys.includes(key)&&keys.every((from,i)=>{
    const route=routes[from],turn=turns?.[from]
    return route?.line===line&&route.stops.length>=2&&route.stops.every(stop=>stop.side===1)&&
      turn?.reverse===false&&turn.to===keys[1-i]
  })
}
