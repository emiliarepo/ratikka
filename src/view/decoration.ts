import {createSteps} from '../steps/index.js'
import {createSompa} from '../sompa/index.js'
import {createVerkko} from '../verkko/index.js'
import {genericParts,replacements} from '../landmarks/replacements.js'
import {createKivitalo} from '../kivitalo/index.js'
import {group} from './mesh.js'
import {streetScene} from './street.js'
import {createFronts} from '../streetfront/index.js'
import {createResidential} from '../residential/index.js'
import {createGranite} from '../granite/index.js'
import {createQuays} from '../quays/index.js'
import {createNiemi} from '../niemi/index.js'
import {createMeilahti} from '../meilahti/index.js'
import {createKarhupuisto} from '../karhupuisto/index.js'
import {createHaakon} from '../haakon/index.js'
import type {Object3D} from 'three'
import type {Tile} from '../core/spatial.js'
import type {Season} from './weather.js'
import type {buildingKit} from './buildings.js'

export interface DecorationCity {
  replacements?:Set<string>
  mobile?:boolean
  quality?:number
  buildings:Pick<ReturnType<typeof buildingKit>,'fronts'|'plaster'>
  customTile?:((tile:Tile,level:0|1|2)=>Object3D|null)|null
}
type Appearance={season:Season;night?:number}
interface TileDetail {
  makeTile(tile:Tile,level:number):Object3D|null|undefined
  update(ctx:Appearance):void
  dispose?():void
}


export function decorate(city:DecorationCity,fronts:unknown){
  const excluded=city.replacements??replacements
  city.buildings.fronts=fronts
  const kits:readonly TileDetail[]=[createSteps(),createNiemi(),createMeilahti(),createHaakon(),createKarhupuisto(),createSompa(),createVerkko(),createFronts(fronts),createResidential(()=>!!city.mobile||city.quality===0,fronts),createGranite(),createQuays(),
    createKivitalo(fronts,city.buildings.plaster,excluded)]
  city.customTile=(tile,l)=>{
    let base=streetScene(tile,l)
    const parts=genericParts(tile,excluded)
    for(const kit of kits){
      const detail=kit.makeTile(parts,l)
      if(!detail)continue
      if(!base)base=group('Ranta '+tile.key)
      base.add(detail)
    }
    return base
  }
  return {
    update(ctx:Appearance){for(const kit of kits)kit.update(ctx)},
    dispose(){for(const kit of kits)kit.dispose?.()}
  }
}
