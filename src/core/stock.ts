import {shortPlatforms} from './compact.js'
import type {Routes} from './route.js'
import type {Turns} from './duties.js'
import * as sm5 from '../lahijuna/interior.js'
import * as standard from '../interior/index.js'
import * as layout from '../interior/layout.js'
import * as valmet from '../valmet/interior.js'
import * as cityArtic from '../x34/interior.js'
import * as restaurant from '../sparakoff/interior.js'

export {shortPlatforms}
export type Stock = 'sm5'|'x54'|'x34'|'valmet'|'sparakoff'
export const x34Number=(n:number)=>Number.isInteger(n)&&n>=403&&n<=472
export function supportsX54(key:string,routes:Routes){
  if(routes[key]?.vehicle==='sm5')return false
  const line=routes[key]?.line
  if(!shortPlatforms(line))return !!routes[key]
  return (line==='4'||line==='5')&&routes[line+'-0']?.longTram===true&&routes[line+'-1']?.longTram===true
}
export const valmetNumber=(n:number)=>Number.isInteger(n)&&n>=71&&n<=112
const artic={...standard,...layout}
export const interior=(stock?:Stock)=>stock==='sm5'?sm5:stock==='sparakoff'?restaurant:stock==='valmet'?valmet:stock==='x34'?cityArtic:artic

// A through car must fit every boarding island on its duty, including
// the shared western berths and the non-revenue curve at Kuusitie.
const through=[
  ['2-0','2-1','3-0','3-1'],
  ['7-0','7-1','9-0','9-1'],
  ['5T-0','5T-1','1T-0','1T-1']
]
export function valmetLine(line:string|undefined):boolean{
  return line==='13'||line==='11'||shortPlatforms(line)
}

export function supportsValmet(key:string,routes:Routes,turns?:Turns){
  const line=routes[key]?.line
  if(!line||!valmetLine(line))return false
  const keys=through.find(group=>group.includes(key))??[line+'-0',line+'-1']
  return keys.includes(key)&&keys.every((from,i)=>{
    const route=routes[from],turn=turns?.[from]
    return route?.line===from.split('-')[0]&&route.stops.length>=2&&route.stops.every(stop=>stop.side===1)&&
      turn?.reverse===false&&turn.to===keys[(i+1)%keys.length]
  })
}
