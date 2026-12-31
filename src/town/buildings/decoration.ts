import {createSteps} from '../streets/steps/index.js'
import {createSompa} from '../places/sompa/index.js'
import {createVerkko} from '../track/wire-supports/index.js'
import {mallLights} from '../landmarks/jokeri/index.js'
import {sites} from '../landmarks/jokeri/sites.js'
import {genericParts,replacements,shopWalls} from '../landmarks/replacements.js'
import {createKivitalo} from './stone/index.js'
import {group} from '../../render/mesh.js'
import {initialLevel} from '../../render/levels.js'
import {streetSteps} from '../../scene/street.js'
import {createFronts} from './shopfronts/index.js'
import {modelRows} from './shopfronts/model.js'
import {createResidential} from './residential/index.js'
import {createUnits} from './residential/units.js'
import {modelled} from '../../render/models.js'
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
type Appearance={season:Season;night?:number;hour?:number;time?:number}
interface TileDetail {
  makeTile(tile:Tile,level:number):Object3D|null|undefined
  /** The same in steps, where it can take long. */
  steps?(tile:Tile,level:number):Work<Object3D|null>
  update(ctx:Appearance):void
  dispose?():void
}

/** The houses that get shop fronts: those of the city, and the walls that a model leaves to it. Phones keep the plain ones. */
function shopping(tile:Tile,parts:Tile):Tile{
  const own=initialLevel.compact||parts===tile?[]:tile.buildings.flatMap(b=>{
    const walls=shopWalls.get(b.id)
    return walls?[{...b,sompa:{fronts:modelRows(tile,b,walls)}}]:[]
  })
  return own.length?{...parts,buildings:[...parts.buildings,...own]}:parts
}

/** Detailed streets share the sky with the window and wall shaders. */
export function decorate(city:DecorationCity,fronts:unknown,sky?:Parameters<typeof createKivitalo>[3]){
  const excluded=city.replacements??replacements
  city.buildings.fronts=fronts
  const quays=createQuays(),units=sky&&modelled()?createUnits(sky):undefined,shops=createFronts(fronts,sky,units)
  const kits:readonly TileDetail[]=[createSteps(),createNiemi(),createMeilahti(),createHaakon(),createKarhupuisto(),createSompa(),createVerkko(),shops,createResidential(fronts,city,sky?.grains.value,units),createRoofs(city),quays,
    createKivitalo(fronts,city.buildings.plaster,excluded,sky)]
  city.customTile=function*(tile,l){
    let base=yield* streetSteps(tile,l)
    let ready=false
    try{
      const parts=genericParts(tile,excluded)
      for(const kit of kits){
        yield
        const of=kit===shops?shopping(tile,parts):parts,detail=kit.steps?yield* kit.steps(of,l):kit.makeTile(of,l)
        if(!detail)continue
        if(!base)base=group('Ranta '+tile.key)
        base.add(detail)
        if(kit===quays)base.userData.quay=detail
        // Balcony towers stand on the ground, so the walls of the tile take them in.
        if(detail.userData.barriers)base.userData.barriers=detail.userData.barriers
        // The lamps look for the light of shop windows on the tile itself.
        if(detail.userData.shops)base.userData.shops=detail.userData.shops
        // The flags look for their poles there.
        if(detail.userData.masts)base.userData.masts=detail.userData.masts
        // The ears look for what drips and creaks there.
        if(detail.userData.pipes)base.userData.pipes=detail.userData.pipes
        if(detail.userData.blades)base.userData.blades=detail.userData.blades
      }
      if(excluded.has(sites.sello.id)&&tile.buildings.some(b=>b.id===sites.sello.id)){
        if(!base)base=group('Ranta '+tile.key)
        base.userData.shops=[...base.userData.shops??[],...mallLights()]
      }
      ready=true
      return base
    }finally{
      if(!ready)base?.userData.dispose()
    }
  }
  return {units,
    update(ctx:Appearance){for(const kit of kits)kit.update(ctx)},
    dispose(){for(const kit of kits)kit.dispose?.();units?.dispose()}
  }
}
