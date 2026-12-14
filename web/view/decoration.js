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

export function decorate(city,fronts){
  city.buildings.fronts=fronts
  const kits=[createNiemi(),createMeilahti(),createHaakon(),createKarhupuisto(),createSompa(),createVerkko(),createFronts(fronts),createResidential(),createGranite(),createQuays(),
    createKivitalo(fronts,city.buildings.plaster,replacements)]
  city.customTile=(tile,l)=>{
    let base=streetScene(tile,l)
    const parts=genericParts(tile)
    for(const kit of kits){
      const detail=kit.makeTile(parts,l)
      if(!detail)continue
      if(!base)base=group('Ranta '+tile.key)
      base.add(detail)
    }
    return base
  }
  return {
    update(ctx){for(const kit of kits)kit.update(ctx)},
    dispose(){for(const kit of kits)kit.dispose?.()}
  }
}
