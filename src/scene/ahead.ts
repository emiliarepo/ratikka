import type {Session} from '../travel/session.js'
import type {Pose} from '../core/route.js'

/** Metres of finished street that stay ahead of a ride that waits for more. */
const SPARE=48

/** How many times faster a ride may go, so that it does not reach a tile before that is there. It never waits below
 * normal speed. In a tunnel the tiles above count, since they load by the place on the map. The Metro has its own journey
 * and is never held. */
export function streetsAhead({mode,rate,train,route}:Pick<Session,'mode'|'rate'|'train'>&{route:{pose(s:number):Pick<Pose,'x'|'z'>}},stands:(at:Pick<Pose,'x'|'z'>)=>boolean){
  if(mode!=='ride'||rate<=1)return Infinity
  const speed=Math.max(4,Math.abs(train.speed)),way=train.direction===-1?-1:1
  for(let d=0;d<=speed*rate+SPARE;d+=8)if(!stands(route.pose(train.s+way*d)))return Math.max(1,(d-SPARE)/speed)
  return Infinity
}
