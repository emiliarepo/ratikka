// Resolve all static landmark replacements once. A site has exactly one
// facade at street and skyline distances, even when a neighbour tile is
// the owner of the source building. Keep registry data for inspection.
import {replacedIds as metro} from '../core/vuorikatu.js'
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

export const replacementGroups={south,redi,tripla,station,theatre,yard,metro,skyline,tori,ateneum,ympyra,halli}
export const replacements=new Set(Object.values(replacementGroups).flat())

export function genericParts<B extends {id: string},T>(tile: T & {buildings: B[]}){
  if(!tile.buildings.some(b=>replacements.has(b.id)))return tile
  return {...tile,buildings:tile.buildings.filter(b=>!replacements.has(b.id))}
}
