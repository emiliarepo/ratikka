import type {Ground} from '../../../town/ground/spatial.js'
import {crossedStreetPortal,withJambs,type StreetThreshold} from '../../parts/access/street-portal.js'
import {hertsiExit} from './local-hertsi-walk.js'
import {hertsiPublicLabel} from '../hertsi/access.js'
import {itisDLeaves} from '../itakeskus/d-native.js'
import {ITAKESKUS} from '../itakeskus/layout.js'
import {siiliAThreshold} from '../siilitie/a-dispatch.js'
import {siiliBThreshold} from '../siilitie/b-dispatch.js'
import {SIILI_A,SIILI_B} from '../siilitie/survey.js'
import type {Point} from '../../parts/platforms/frame.js'
import type {MappedStationWalk} from '../../../travel/metro/journey.js'
import {HERTSI,type AccessRoute} from './geometry.js'
import type {EasternScene} from './scene.js'

function threshold(route:AccessRoute):StreetThreshold{
  if(route.id===SIILI_A)return siiliAThreshold()
  if(route.id===SIILI_B)return siiliBThreshold()
  if(route.station===ITAKESKUS&&route.door==='D'){
    const pair=itisDLeaves(route)
    if(!pair)throw Error('Missing Itäkeskus vestibule')
    return pair.outer.threshold
  }
  return {point:route.street,outward:route.outward,halfWidth:route.station===HERTSI?.65:.97}
}

export function easternRooms(atlas:EasternScene,ground:Ground,routes:readonly AccessRoute[]){
  const rooms=new Map<string,MappedStationWalk>()
  for(const id of new Set(routes.map(r=>r.station))){
    const room=atlas.room(id,routes.filter(r=>r.station===id),ground)
    if(!room)throw Error('Missing physical station '+id)
    rooms.set(id,room)
  }
  const gates=[...new Map(routes.map(r=>[r.id,r])).values()].map(route=>{
    const gate=threshold(route)
    return {route,station:route.station,entrance:route.id,threshold:gate,label:hertsiPublicLabel(route.id)??route.door}
  })
  for(const [id,room] of rooms)rooms.set(id,{...room,contact:withJambs(room.contact,
    gates.filter(g=>g.station===id).map(g=>id===HERTSI?hertsiExit(g.route):g.threshold))})
  function crossing(from:Point,to:Point,entering:boolean,station?:string){
    for(const gate of gates){
      const {route,threshold}=gate
      if(station!==undefined&&route.station!==station)continue
      if(!crossedStreetPortal(threshold,from,to,entering))continue
      const [x,y,z]=entering?from:to
      const street=ground.surface(x,z,y)
      if(street.blocked||street.missing||street.kind==='water'||Math.abs(y-street.y)>.15)continue
      const {contact}=rooms.get(route.station)!
      const h=contact.floor(from,to[0],to[2])
      if(h===undefined||Math.abs(h-to[1])>.16||contact.obstructed(from,[to[0],h,to[2]]))continue
      return gate
    }
  }
  return {rooms,gates,crossing}
}
