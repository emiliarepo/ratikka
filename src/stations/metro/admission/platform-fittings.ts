import type {Scene} from 'three'
import type {Ground} from '../../../town/ground/spatial.js'
import type {MetroData} from '../../../travel/metro/data.js'
import type {StreetPortals} from '../../parts/access/street-portal.js'
import type {PlatformFittings} from '../../parts/platforms/index.js'
import {AALTO} from '../aalto/layout.js'
import {tapiolaPlaces} from '../tapiola/scenery.js'
import {westRoomFit} from './native-west.js'
import {mountedSourceSornainenA} from './source-sorn-a.js'

/** What the open street doors change on the platforms below them. */
export function platformFittings(portals:StreetPortals|undefined,scene:Scene,data:MetroData,ground:Ground):PlatformFittings{
  const aalto=!!westRoomFit(portals,scene,data,AALTO)
  return {aaltoA:aalto,aaltoB:aalto,tapiola:tapiolaPlaces.get(ground)?.room,sornainen:mountedSourceSornainenA(portals,scene,data)?.apron}
}
