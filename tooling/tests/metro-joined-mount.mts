import type {Station} from '../web/metro/stations/frame.js'
import {createCentralStreetPortals} from '../web/metro/central/street-portals.js'
import {createUniversityPublicPortals} from '../web/metro/central/university-public-portal.js'
import {createHakaniemiNorthPortals} from '../web/metro/east/hakaniemi-north-portal.js'
import {createKoivusaariStreet} from '../web/metro/west/koivusaari-street.js'
import {createLauttasaariStreet} from '../web/metro/west/lauttasaari-street.js'
import {createRuoholahtiStreet} from '../web/metro/west/ruoholahti-street.js'
import {createKalasatamaStreetA} from '../web/metro/kalasatama/street-a.js'

/** The same pre-Kamppi registered pilots in the fixed 16-station archive.
 * Does not claim Itäkeskus and Keilaniemi's separate route-owned adapters. */
export function sharedMountedDoors(stations:readonly Station[],fennia=false){
  const by=(id:string)=>stations.find(s=>s.id===id)!
  const lautta=createLauttasaariStreet('light',by('1000118'),true)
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
