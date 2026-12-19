import type {Scene} from 'three'
import type {MetroData} from '../data.js'
import {createRuoholahtiStreet,ruoholahtiStreetStation} from '../west/ruoholahti-street.js'
import {centralAreaFamily,centralAreaLeaf} from './native-central-area.js'
import type {StreetPortals} from './street-portal.js'

const role='ruoholahti-depth',station=ruoholahtiStreetStation
// A and B are the two genuine leaves of the existing western ticket hall.
// Their newly shared depth draw is a candidate until a combined real walk.
export const ruoholahtiWestPublic=centralAreaFamily('ruoholahti-west-a-b',role,[
    centralAreaLeaf(station,'12-0','n2399857026','A',[-1769.1117680478026,3.732,745.9362993754058],
      -1.6375358489222003,2.235,true,role),
    centralAreaLeaf(station,'12-0','n4734044267','B',[-1765.3303079888058,3.846,752.8495044079658],
      3.07485313146249,1.18,true,role),
  ],(quality,stations)=>{
    const packed=stations.find(s=>s.id===station)
    if(!packed||!packed.platform.every(p=>p[1]===-22))throw Error('Ruoholahti requires the exact existing platform')
    return createRuoholahtiStreet(quality,packed,true).doors
  },leaves=>{
    const [a,b]=leaves
    if(a&&b&&a.group===b.group&&a.contact===b.contact&&a.contact.interaction&&
      a.contact.advanceSupport&&a.additionalStationRoomCuts)return a
  })

export function nativeRuoholahtiFrame(registry:StreetPortals|undefined,scene:Scene,data:MetroData,walking:boolean,stationId:string){
  if(!registry||!walking||stationId!==station)return false
  const doors=registry.componentsAt(station)
  return doors.length===1&&ruoholahtiWestPublic.mounted(registry,scene,data,doors[0])
}
