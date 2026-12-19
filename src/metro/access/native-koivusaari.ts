import {createKoivusaariStreet,koivusaariStation,sotkatieDoor} from '../west/koivusaari-street.js'
import {centralAreaFamily,centralAreaLeaf} from './native-central-area.js'

const role='koivusaari-depth'
export const koivusaariPublic=centralAreaFamily('koivusaari-sotkatie-a',role,[
  {...centralAreaLeaf(koivusaariStation,'12-0',sotkatieDoor,'A',[-5040.633947518627,.34,733.0198351841078],
    -2.823109278941968,1.13,true,role),replaces:['bw92137700']},
],(quality,stations)=>{
  const station=stations.find(s=>s.id===koivusaariStation)
  if(!station||station.platforms||!station.platform.every(p=>p[1]===-30))throw Error('Missing Sotkatie island')
  return [createKoivusaariStreet(quality,station).portal]
},([a])=>a?.contact.advanceCarrier&&a.contact.interaction&&a.stationRoomCut?a:undefined)
