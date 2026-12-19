import {createKeilaGNativePortal} from '../web/metro/keilaniemi/g-native-source.js'
import {KEILANIEMI,KEILA_G} from '../web/metro/keilaniemi/geometry.js'
import {createCentralStreetPortals} from '../web/metro/central/street-portals.js'
import {createCentralEastStreetPortals} from '../web/metro/central/east-street-portals.js'
import {createKalasatamaStreetA,kalaNorthA,kalaSouthA,kalaStreetStation} from '../web/metro/kalasatama/street-a.js'
import {createLauttasaariStreet} from '../web/metro/west/lauttasaari-street.js'
import {lauttaBEntrance,lauttaBStation,lauttisUpperEast,lauttisUpperWest} from '../web/metro/west/lauttasaari-b-admission.js'
import {crossedStreetPortal,type StreetThreshold} from '../web/metro/access/street-portal.js'
import type {Point,Station} from '../web/metro/stations/frame.js'
import type {NativeStreetFactoryGroup} from '../web/metro/access/native-release-factory.js'
import type {PhysicalReviewInput} from './metro-native-contract-draft.mjs'

const a='n189437356',b='n2261292458',o='n1003278927'
const jWest='n315279614',jEast='n315279616',k='n315285956',l='n189440704'
const lauttaA='n4169114696'
export const compassIds={a,b,o} as const
export const railIds={jWest,jEast,k,l} as const
const lookup=(stations:readonly Station[],id:string)=>{
  const row=stations.filter(s=>s.id===id)
  if(row.length!==1)throw Error('Room parity needs exactly one packed station '+id)
  return row[0]
}
type RoomFactory=NativeStreetFactoryGroup&{
  readonly leaves:readonly PhysicalReviewInput[]
  readonly connectedComponents:readonly (readonly string[])[]
}
const leaf=(station:string,entrance:string,label:string,packed=false,renderer?:PhysicalReviewInput['renderer']):PhysicalReviewInput=>({
  station,entrance,label,owner:packed?{kind:'packed',packedId:entrance}:{kind:'world'},...(renderer?{renderer}:{}),
})
function room(name:string,leaves:RoomFactory['leaves'],connectedComponents:RoomFactory['connectedComponents'],build:RoomFactory['build']):RoomFactory{
  return {name,leaves,entrances:leaves.map(x=>x.entrance),connectedComponents,build}
}
/** Tooling only; complete factory families with separate physical contacts.
 * No status in this draft can select the running game or grant a release. */
export const exactGeometryGroups:readonly RoomFactory[]=[
  room('central-compass',[
    leaf('1000103',a,'A',true,'central-west-depth'),leaf('1000103',b,'B'),leaf('1000103',o,'O'),
  ],[[a],[b],[o]],quality=>createCentralStreetPortals(quality,true,true)),
  room('central-railway-k1',[
    leaf('1000103',k,'K'),leaf('1000103',l,'L'),
    leaf('1000103',jWest,'J',false,'central-railway-depth'),leaf('1000103',jEast,'J',false,'central-railway-depth'),
  ],[[k,l,jWest,jEast]],quality=>createCentralEastStreetPortals(quality,true,true)),
  room('kalasatama-two-real-a-leaves',[
    leaf(kalaStreetStation,kalaNorthA,'A',true),leaf(kalaStreetStation,kalaSouthA,'A',true),
  ],[[kalaNorthA,kalaSouthA]],(quality,stations)=>createKalasatamaStreetA(quality,lookup(stations,kalaStreetStation),true,true).doors),
  room('lauttasaari-mall-with-separate-a',[
    leaf(lauttaBStation,lauttaA,'A',true),leaf(lauttaBStation,lauttaBEntrance,'B',true),
    leaf(lauttaBStation,lauttisUpperWest,'B · Lauttis west'),
    leaf(lauttaBStation,lauttisUpperEast,'B · Lauttis east'),
  ],[[lauttaA],[lauttaBEntrance,lauttisUpperWest,lauttisUpperEast]],(quality,stations)=>{
    const {a,b}=createLauttasaariStreet(quality,lookup(stations,lauttaBStation),true,false,true)
    return [a.portal,b.portal,...b.mallPortals]
  }),
]
/** Physical sweep at body width, keeping packed support/render checks separate. */
export function parityMouth(door:StreetThreshold){
  const [x,y,z]=door.point,[s,c]=[Math.sin(door.outward),Math.cos(door.outward)]
  const at=(along:number,lateral=0,height=0):Point=>[x+s*along+c*lateral,y+height,z-c*along+s*lateral]
  const inside=at(-.12),outside=at(.12),edge=door.halfWidth+.04
  return {
    inside,outside,
    enter:crossedStreetPortal(door,outside,inside,true),
    leave:crossedStreetPortal(door,inside,outside,false),
    blockedOppositeSide:!crossedStreetPortal(door,at(.12,edge),at(-.12,edge),true)&&
      !crossedStreetPortal(door,at(.12,-edge),at(-.12,-edge),true),
    blockedWrongLevel:!crossedStreetPortal(door,at(.12,0,.81),at(-.12,0,.81),true),
    blockedLongStep:!crossedStreetPortal(door,at(2.1),inside,true),
  }
}

/** A no-default sample composition for the two exact source studies. The
 * supporting leaves keep their physical contacts and shared geometry;
 * only reviewed origins obtain source renderer authority. */
const pairedGroups=new Set(['kalasatama-two-real-a-leaves','lauttasaari-mall-with-separate-a'])
export const sourceOwnedWestEastGroups=exactGeometryGroups.filter(g=>pairedGroups.has(g.name)).map(g=>({
  ...g,
  leaves:g.leaves.map(leaf=>{
    const renderer:PhysicalReviewInput['renderer']=leaf.entrance===lauttisUpperWest?'lauttasaari-b-depth':
      leaf.entrance===kalaNorthA||leaf.entrance===kalaSouthA?'kalasatama-a-dual-lift-depth':undefined
    return renderer?{...leaf,renderer}:leaf
  }),
}))


// The G branch has a single signed line-15-side origin. B is a distinct
// door, despite reaching the same lower landing. No public defaults.
export const sourceOwnedKeilaGGroup=room('keilaniemi-g-line15',[
  leaf(KEILANIEMI,KEILA_G,'G',true,'keilaniemi-g-depth'),
],[[KEILA_G]],createKeilaGNativePortal)
