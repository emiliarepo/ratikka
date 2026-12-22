import type {StreetPortals} from '../../parts/access/street-portal.js'

// Under the exact west pilot the opposite, still unfitted Narinkka bank
// must not be offered as a menu hop or stand-in street sign.
export function deferKamppiNarinkka(station:string,entrance:string,portals?:Pick<StreetPortals,'ownsArtwork'>){
  return station==='1000102'&&entrance==='n256267084'&&portals?.ownsArtwork(station,'n14258325022')===true&&!portals.ownsArtwork(station,entrance)
}
