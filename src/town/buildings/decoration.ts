import {createSteps} from '../streets/steps/index.js'
import {createSompa} from '../places/sompa/index.js'
import {createVerkko} from '../track/wire-supports/index.js'
import {genericParts,replacements} from '../landmarks/replacements.js'
import {createKivitalo} from './stone/index.js'
import type {Node} from 'three/webgpu'
import {group} from '../../render/mesh.js'
import {streetSteps} from '../../scene/street.js'
import {createFronts} from './shopfronts/index.js'
import {createResidential} from './residential/index.js'
import {createRoofs} from './roofs/index.js'
import {createQuays} from '../water/quays/index.js'
import {createNiemi} from '../places/koirasaaret/index.js'
import {createMeilahti} from '../places/meilahti/index.js'
import {createKarhupuisto} from '../places/karhupuisto/index.js'
import {createHaakon} from '../places/haakon/index.js'
import type {Object3D} from 'three'
import type {Tile} from '../ground/spatial.js'
import type {Season} from '../../render/weather.js'
import type {buildingKit} from './index.js'
import type {Work} from '../../core/works.js'

export interface DecorationCity {
  replacements?:Set<string>
  mobile?:boolean
  level?:{passes:number}
  buildings:Pick<ReturnType<typeof buildingKit>,'fronts'|'plaster'>
  customTile?:((tile:Tile,level:0|1|2)=>Work<Object3D|null>)|null
}
type Appearance={season:Season;night?:number;hour?:number}
interface TileDetail {
  makeTile(tile:Tile,level:number):Object3D|null|undefined
  /** The same in steps, where it can take long. */
  steps?(tile:Tile,level:number):Work<Object3D|null>
  update(ctx:Appearance):void
  dispose?():void
}


/** Shops show a room behind the glass while `rich` is above zero. */
export function decorate(city:DecorationCity,fronts:unknown,rich?:Node<'float'>){
  const excluded=city.replacements??replacements
  city.buildings.fronts=fronts
  const quays=createQuays()
  const kits:readonly TileDetail[]=[createSteps(),createNiemi(),createMeilahti(),createHaakon(),createKarhupuisto(),createSompa(),createVerkko(),createFronts(fronts,rich),createResidential(fronts,city),createRoofs(city),quays,
    createKivitalo(fronts,city.buildings.plaster,excluded)]
  city.customTile=function*(tile,l){
    let base=yield* streetSteps(tile,l)
    const parts=genericParts(tile,excluded)
    for(const kit of kits){
      yield
      const detail=kit.steps?yield* kit.steps(parts,l):kit.makeTile(parts,l)
      if(!detail)continue
      if(!base)base=group('Ranta '+tile.key)
      base.add(detail)
      if(kit===quays)base.userData.quay=detail
      // The lamps look for the light of shop windows on the tile itself.
      if(detail.userData.shops)base.userData.shops=detail.userData.shops
    }
    return base
  }
  return {
    update(ctx:Appearance){for(const kit of kits)kit.update(ctx)},
    dispose(){for(const kit of kits)kit.dispose?.()}
  }
}
