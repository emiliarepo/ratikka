// Resolve all static landmark replacements once. A site has exactly one
// facade at street and skyline distances, even when a neighbour tile is
// the owner of the source building. Keep registry data for inspection.
import {oldHouse,replacedIds as metro} from '../buildings/vuorikatu.js'
import {replacedIds as skyline} from './skyline/index.js'
import {replacedIds as tori} from './tori/index.js'
import {replacedIds as ateneum} from './ateneum/index.js'
import {replacedIds as ympyra} from './ympyra/index.js'
import {replacedIds as halli} from './halli/index.js'

import {replacedIds as station} from './asema/index.js'
import {replacedIds as theatre} from './teatteri/index.js'
import {replacedIds as yard} from './yard/index.js'
import {replacedIds as redi} from './redi/index.js'
import {replacedIds as tripla} from './tripla/index.js'
import {southIds as south} from './south.js'
import {replacedIds as jokeri} from './jokeri/index.js'
import {replacedIds as aalto} from './aalto/index.js'

export const replacementGroups={south,redi,tripla,station,theatre,yard,metro,skyline,tori,ateneum,ympyra,halli}
export const replacements=new Set(Object.values(replacementGroups).flat())
const expanded=new Set([...replacements,...jokeri,...aalto])
export const cityReplacements=(withJokeri:boolean)=>withJokeri?expanded:replacements

/** Models that leave the shops on their street to the city. */
export const shopWalls:ReadonlyMap<string,Pick<typeof oldHouse,'ring'|'top'>>=new Map([[oldHouse.id,oldHouse]])

export function genericParts<B extends {id: string},T>(tile: T & {buildings: B[]},excluded=replacements){
  if(!tile.buildings.some(b=>excluded.has(b.id)))return tile
  return {...tile,buildings:tile.buildings.filter(b=>!excluded.has(b.id))}
}
