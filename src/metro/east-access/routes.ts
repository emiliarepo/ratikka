import type {Point} from '../stations/frame.js'
import {doors,ITAKESKUS,itisWorld,localWalk,platformY,streetY} from '../itakeskus/layout.js'
import {itisStreetRoute,itisVestibule,itisProofFoot} from '../itakeskus/street-proof.js'
import {siiliAPath} from '../siilitie/path.js'
import {siiliSillY,siiliApronY} from '../siilitie/surface.js'
import {SIILI_A,SIILI_B,SIILITIE,siiliThresholds,siiliStudyLevels as levels,siiliWorld} from '../siilitie/survey.js'
import {siiliLiftAccess,siiliLiftCar} from '../siilitie/lift.js'
import {hertsiRoute} from '../hertsi/access.js'

import {metres,type AccessRoute,type Deck,type PublicDoor,type EastKey} from './geometry.js'

const bearing=(from:Point,to:Point)=>Math.atan2(to[0]-from[0],from[2]-to[2])
const between=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
function itis(door:PublicDoor,deck:Deck):AccessRoute|undefined{
  const path=localWalk(door,deck===0?'eastbound':'westbound')
  if(!path)return
  let inPath:Point[]=path.path.slice(1)
  let outside=path.path[0], id=doors[door].id, street=inPath[0]
  if(door==='D'){
    // The route key remains D's real *inner* door. Pickup happens at the
    // different verified outer threshold, then follows the actual turn.
    const {outer,join}=itisVestibule
    const spine=itisStreetRoute('D')
    const from=spine.findIndex(p=>Math.hypot(p[0]-outer.p[0],p[2]-outer.p[1])<.001)
    if(from<1)throw Error('Missing Tallinnanaukio D approach')
    const p=spine[from]
    if(!spine[from+1]||Math.hypot(spine[from+1][0]-join.p[0],spine[from+1][2]-join.p[1])>.001)
      throw Error('Wrong Itis D landing turn')
    street=p
    outside=between(p,spine[from-1],1.6/metres(p,spine[from-1]))
    const y=itisProofFoot(outside)
    if(y===undefined)throw Error('D outside footing')
    outside[1]=y
    inPath=[...spine.slice(from),...path.path.slice(2)]
  }else{
    // Use the actually surveyed apron, not the isolated fixture's flat air.
    const h=itisProofFoot(outside),v=itisProofFoot(street)
    if(h===undefined||v===undefined)throw Error('Missing raised Itis apron '+door)
    outside=[outside[0],h,outside[2]];street=[street[0],v,street[2]]
    inPath=[street,...inPath.slice(1)]
  }
  const route=inPath.map(itisWorld),start=itisWorld(street),front=itisWorld(outside)
  return {key:'Itis '+door as EastKey,door,station:ITAKESKUS,id,deck,
    street:start,outside:front,outward:bearing(start,front),legs:[route],landing:route.at(-1)!}
}

function siili(door:'A'|'B',deck:Deck):AccessRoute{
  const a=siiliThresholds.a,b=siiliThresholds.b
  const destination=siiliWorld([-.91,levels.platform,.16])
  if(door==='A'){
    const street=siiliWorld([a.s,levels.a,a.z])
    const outside=siiliWorld([a.s+1.6,siiliSillY(a.s+1.6,a.z,levels),a.z])
    const path=siiliAPath(street,destination,levels)
    const n=Math.ceil(path.length/.16)
    const lines:Point[]=[]
    for(let i=0;i<=n;i++){const {x,y,z}=path.sample(i/n*path.length);lines.push([x,y,z])}
    return {key:'Siili A',door,station:SIILITIE,id:SIILI_A,deck,outside,street,outward:bearing(street,outside),
      landing:destination,legs:[lines]}
  }
  // Start at the mapped lower B threshold. It is not a staircase nor A's hall.
  const street=siiliWorld([b.s,levels.b,b.z])
  const s=b.walkFrom+1.14,outside=siiliWorld([s,siiliApronY(s,b.z,levels),b.z])
  const cab=siiliLiftAccess('street',levels,1),above=siiliLiftAccess('hall',levels,1)
  const hall=siiliLiftAccess('hall',levels,0)
  return {key:'Siili B',door,station:SIILITIE,id:SIILI_B,deck,outside,street,outward:bearing(street,outside),
    landing:destination,legs:[[street,cab],[above,hall,siiliWorld([siiliLiftCar.x,levels.platform,.72]),
      siiliWorld([6.7,levels.platform,.80]),siiliWorld([1.10,levels.platform,.37]),destination]],lift:true}
}

export function eastRoutes(hertsi=false):AccessRoute[]{
  return ([0,1] as const).flatMap(deck=>[
    ...(['A','B','C','D'] as const).flatMap(door=>{const r=itis(door,deck);return r?[r]:[]}),
    siili('A',deck),siili('B',deck),
    ...(hertsi?(['A','B','C1','C2'] as const).map(door=>hertsiRoute(door,deck)):[]),
  ])
}
export const gateCoordinates={itisPlatform:platformY,itisStreet:streetY,siiliPlatform:levels.platform}
