import {AALTO,AALTO_CAMPUS,AALTO_TIETOTIE,aaltoBearing} from './layout.js'
import {type StreetThreshold} from '../../parts/access/street-portal.js'
import type {Point,Station} from '../../parts/platforms/frame.js'

// n4050038154 on public footway w621574011, not the A Bloc retail interior.
// The sill agrees with loaded city pavement; keep the fitted +6.69 m floor.
const mouth:Point=[-6665.898,6.69,-1671.985]
const foot:Point=[-6665.086,6.69,-1674.702]
const entryBearing=Math.atan2(mouth[0]-foot[0],foot[2]-mouth[2])
export const aaltoAThreshold:StreetThreshold={point:mouth,outward:aaltoBearing(AALTO_CAMPUS,mouth[0],mouth[2]),halfWidth:1.30}
export const aaltoAPavement={x:foot[0],z:foot[2],bearing:entryBearing}
export function aaltoAFits(stations:readonly Station[]){
  const s=stations.find(s=>s.id===AALTO),e=s?.entrances.find(e=>e.id===AALTO_CAMPUS)
  return stations.length===16&&s?.entrances.length===2&&!!e&&e.label==='A'&&e.x===-6666&&e.y===6.69&&e.z===-1673&&
    e.landing[1]===-16.5&&s.entrances.some(b=>b.id===AALTO_TIETOTIE&&b.label==='B'&&b.landing[1]===e.landing[1]&&
    Math.hypot(e.landing[0]-b.landing[0],e.landing[2]-b.landing[2])>80)
}
