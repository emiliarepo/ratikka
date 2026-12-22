import type {Station} from '../web/stations/parts/platforms/frame.js'
import {createCentralStreetPortals} from '../web/stations/metro/central/street-portals.js'
import {createUniversityPublicPortals} from '../web/stations/metro/university/public-portal.js'
import {createHakaniemiNorthPortals} from '../web/stations/metro/hakaniemi/north-portal.js'
import {createKoivusaariStreet} from '../web/stations/metro/koivusaari/street.js'
import {createLauttasaariPublic} from '../web/stations/metro/lauttasaari/street.js'
import {createRuoholahtiStreet} from '../web/stations/metro/ruoholahti/street.js'
import {createKalasatamaStreetA} from '../web/stations/metro/kalasatama/street-a.js'

/** The same pre-Kamppi registered pilots in the fixed 16-station archive.
 * Does not claim Itäkeskus and Keilaniemi's separate route-owned adapters. */
export function sharedMountedDoors(stations:readonly Station[],fennia=false){
  const by=(id:string)=>stations.find(s=>s.id===id)!
  const lautta=createLauttasaariPublic('light',by('1000118'))
  const rue=createRuoholahtiStreet('light',by('1000101'),true)
  const kala=createKalasatamaStreetA('light',by('1000107'),true)
  return [
    ...createCentralStreetPortals('light',true,true,true,true,true,true,true,true,true),
    createKoivusaariStreet('light',by('1000119')).portal,
    lautta.a.portal,lautta.b.portal,...lautta.b.mallPortals,
    ...createHakaniemiNorthPortals('light'),...rue.doors,...kala.doors,
    ...createUniversityPublicPortals('light',by('1000104'),true,true,true,true,fennia),
  ]
}
