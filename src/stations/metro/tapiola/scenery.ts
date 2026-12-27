import type {Work} from '../../../core/works.js'
import {Group} from 'three'
import type {Ground} from '../../../town/ground/spatial.js'
import type {Surroundings,StationScenery} from '../../room.js'
import {fitsHApproach,hApproachCell} from './h-approach.js'
import {helmakujaDeck} from './h-deck.js'
import {H_HALL_Y,isTapiolaH} from './h-route.js'
import {tapiolaSteps,type createTapiola} from './index.js'
import {ainoaGarden} from './kirjokansi.js'
import {tapiolaId} from './layout.js'
import {squareFront,squareShells} from './merituulentori.js'
import {ainoaPodium,ainoaPodiumIds} from './podium.js'
import {ainoaResidences,towers} from './residences.js'

interface Place {deck:ReturnType<typeof helmakujaDeck>;room?:ReturnType<typeof createTapiola>}
/** What stands on each ground, for the street door and the platform that join it. */
export const tapiolaPlaces=new WeakMap<Ground,Place>()

const replaced=new Set([...squareShells,...ainoaPodiumIds])

/** The deck at Helmakuja, the hall below it and the shopping centre above. */
export function* scenery({metro,ground,quality,parts}:Surroundings):Work<StationScenery|undefined>{
  const station=metro.stations.find(isTapiolaH)
  if(!station||!metro.helmakuja)return
  const connected=parts.has('tapiola-h')&&fitsHApproach({helmakuja:metro.helmakuja,stations:metro.stations})
  const deck=helmakujaDeck(connected,()=>ground.tiles.has(hApproachCell))
  yield
  const room=connected?yield* tapiolaSteps(station,quality,{platform:station.platform[0][1],hall:H_HALL_Y,westHalf:-9,terminal:1},true,true):undefined
  if(room)room.group.name='Tapiola · signed Helmakuja vestibule, lift, hall and island'
  ground.tapiola=deck
  tapiolaPlaces.set(ground,{deck,room})
  return {station:tapiolaId,bridge:deck.group,room:room?.group,
    furnish:room&&(tile=>{
      if(!tile.buildings.some(({id})=>replaced.has(id)||towers.has(id)))return
      const group=new Group()
      const release=[squareFront(tile,group),ainoaPodium(tile,group),ainoaGarden(tile,group),ainoaResidences(tile,group)]
      group.userData.dispose=()=>release.forEach(free=>free?.())
      return {group,replaced}
    }),
    update:room&&((eye,time)=>room.updateStreet(eye,time,ground.tiles)),
    dispose(){deck.dispose();room?.dispose()}}
}
