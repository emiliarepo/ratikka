import {compassRooms,kompassFronts,kompassShopEdge} from '../../stations/metro/central/kompass-finish.js'
import {centralBankHead,centralBankRun,centralBankWorld} from '../../stations/metro/central/bank-frame.js'
import {asemaEastApproaches,asemaJRailSocket,asemaPlanWorld,asemaStand,onAsemaFloor} from '../../stations/metro/central/asematunneli-east.js'
import {asemaLevel,discColumns,islandOutline,UPPER,plainColumns,shopRoomsOf} from '../../stations/metro/central/asematunneli-plan.js'
import {centralQFitSill,pSill,westWell} from '../../stations/metro/central/asematunneli-q-fit.js'
import {railwayHallFrame,railwayWell} from '../../stations/metro/central/railway-hall-j.js'
import {shopPlaces} from '../../stations/parts/passage/shops.js'
import {seed} from '../people/kit.js'
import {railFrontage} from '../../town/landmarks/asema/hall-frontage.js'
import type {Point} from '../../stations/parts/platforms/frame.js'
import type {Node,Passage} from './index.js'

const LEVEL=-.8
const plan=(x:number,z:number,room:number):Node=>[...asemaStand([x,z]),room]
const hall=railwayHallFrame(asemaJRailSocket).world
const j=(s:number,h:number,d=0):Node=>[...hall([s,h,d]),.5]
const bank=(s:number,h:number,d:number,room:number):Node=>[...centralBankWorld([s,h,d]),room]
/** Along the stone steps of a pavilion, beside its escalator. */
function pavilion(code:'K'|'L'){
  const {street,lower}=asemaEastApproaches[code],dx=street[0]-lower[0],dz=street[2]-lower[2],n=Math.hypot(dx,dz)
  return (s:number):Node=>{
    const y=lower[1]+(street[1]-lower[1])*Math.max(0,Math.min(1,s/n))
    return [lower[0]+(s*dx+.8*dz)/n,y,lower[2]+(s*dz-.8*dx)/n,.3]
  }
}
const k=pavilion('K'),l=pavilion('L')
const beyond=(low:Readonly<Point>,sill:Readonly<Point>,s:number):Node=>{
  const n=Math.hypot(sill[0]-low[0],sill[2]-low[2])
  return [sill[0]+(sill[0]-low[0])/n*s,sill[1],sill[2]+(sill[2]-low[2])/n*s,.4]
}
const qFoot:Point=[-228.55,LEVEL,-43.7],rFoot:Point=[-258.15,LEVEL,-42.77]
const {head,foot}=railwayWell,rise=railFrontage.floor-LEVEL-UPPER
const windows=shopRoomsOf(true).flatMap(({front,back},i)=>{
  // The longest window of each shop, somewhat off its doors.
  const [a,b]=front.slice(1).map((q,n)=>[front[n],q] as const).reduce((m,e)=>Math.hypot(e[0][0]-e[1][0],e[0][1]-e[1][1])>Math.hypot(m[0][0]-m[1][0],m[0][1]-m[1][1])?e:m)
  const long=Math.hypot(b[0]-a[0],b[1]-a[1]),t=i%2?.24:.77,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t
  if(long<30)return []
  let nx=-(b[1]-a[1])/long,nz=(b[0]-a[0])/long
  const inner=back[0]
  if((inner[0]-x)*nx+(inner[1]-z)*nz>0){nx=-nx;nz=-nz}
  const p=asemaStand([x+nx*8.5,z+nz*8.5]),w=asemaPlanWorld([x,0,z])
  return [{at:p,yaw:Math.atan2(-(w[0]-p[0]),-(w[2]-p[2])),plan:[x+nx*8.5,z+nz*8.5] as const}]
})
const flat=([x,z]:readonly [number,number]):[number,number]=>{const [u,,v]=asemaPlanWorld([x,0,z]);return [u,v]}
/** Somebody behind every counter, and about every third seat of the cafés taken at noon. */
const indoors=shopRoomsOf(true).flatMap((room,i)=>{
  const {staff,seats}=shopPlaces({...room,front:room.front.map(flat),back:room.back.map(flat)})
  const up=([x,z]:readonly [number,number]):Point=>[x,LEVEL+(room.upper?UPPER:0),z]
  return [...staff.map(s=>({...s,at:up(s.at),from:.02})),...seats.map((s,k)=>({...s,at:up(s.at),from:.12+1.5*seed(i*31+k*7+5)/4294967296}))]
})
const lowerRooms=compassRooms(centralBankWorld,centralBankRun)
const lowerWindows=kompassFronts.map(({start,end,side})=>{
  const s=centralBankRun+start+(end-start)*.28
  const at=centralBankWorld([s,17.8,side*(kompassShopEdge-.85)])
  const [x,,z]=centralBankWorld([s,17.8,side*kompassShopEdge])
  return {at,yaw:Math.atan2(at[0]-x,at[2]-z),near:'compass'}
})
const nodes={
  north:plan(507,186,1.4),northWest:plan(405,192,1.5),stepHead1:plan(400,215,1.8),stepFoot1:plan(400,237,1.8),west:plan(396,330,1.8),middle:plan(396,452,1.8),southWest:plan(396,578,1.5),southBend:plan(425,652,.6),
  south:plan(495,660,1.3),southEast:plan(640,652,1.3),east:plan(645,440,1.5),northEast:plan(640,192,1.4),stepHead2:plan(642,215,1.2),stepFoot2:plan(642,237,1.2),
  jDoor:j(.4,0,.26),jLobby:j(8,0,.26),jFoot:j(foot-.3,0),jHead:j(head,rise),j:j(head+5,rise),
  kTurn:plan(322,172,.6),kDoor:plan(275,140,.4),kFoot:k(-.4),kHead:k(9.2),k:k(19),
  lTurn:plan(705,140,.5),lFoot:l(-.4),lHead:l(11.3),l:l(19),
  qFoot:[qFoot[0]-.9,LEVEL,qFoot[2],.3],qHead:beyond(qFoot,centralQFitSill,-.1),q:beyond(qFoot,centralQFitSill,4),
  rFoot:[rFoot[0]+.9,LEVEL,rFoot[2],.3],rHead:beyond(rFoot,westWell.sill,-.1),r:beyond(rFoot,westWell.sill,4),
  doorsWest:plan(496,700,.7),doorsEast:plan(554,700,.7),lobby:plan(530,716,.5),lobbyEast:plan(900,712,.5),
  pFoot:[-202.2,LEVEL,-38.7,.3],pHead:[-192.3,pSill[1],-38.7,.3],p:[pSill[0]+3,pSill[1],-39.5,.5],
  bankNorth:plan(308,390,.7),bankSouth:plan(308,500,.7),
  bankHead:bank(centralBankRun+30,21.2,0,1.6),stepHead:bank(centralBankRun+28.4,21.2,0,1.2),stepFoot:bank(centralBankRun+18.6,17.8,0,1.2),
  compass:bank(centralBankRun+9,17.8,0,1.6),gates:bank(centralBankRun+4,17.8,0,.5),metro:bank(-6,0,0,.5),
  // Up on the inner lane of one side and down on that of the other, each through the gate before it.
  upFoot:bank(0,0,.9,.1),upHead:bank(centralBankRun,17.8,.9,.1),downHead:bank(centralBankRun,17.8,-.9,.1),downFoot:bank(0,0,-.9,.1),

} satisfies Record<string,Node>
type Name=keyof typeof nodes
const links:readonly (readonly [Name,Name,'one way'?])[]=[
  ['north','northWest'],['northWest','stepHead1'],['stepHead1','stepFoot1'],['stepFoot1','west'],['west','middle'],['middle','southWest'],['southWest','southBend'],['southBend','south'],['south','southEast'],['southEast','east'],['east','stepFoot2'],['stepFoot2','stepHead2'],['stepHead2','northEast'],['northEast','north'],
  ['north','jDoor'],['jDoor','jLobby'],['jLobby','jFoot'],['jFoot','jHead'],['jHead','j'],['northWest','kTurn'],['kTurn','kDoor'],['kDoor','kFoot'],['kFoot','kHead'],['kHead','k'],
  ['northEast','lTurn'],['lTurn','lFoot'],['lFoot','lHead'],['lHead','l'],['southEast','qFoot'],['qFoot','qHead'],['qHead','q'],
  ['southWest','rFoot'],['southBend','rFoot'],['rFoot','rHead'],['rHead','r'],['south','doorsWest'],['southEast','doorsEast'],['doorsWest','lobby'],['doorsEast','lobby'],
  ['lobby','lobbyEast'],['lobbyEast','pFoot'],['pFoot','pHead'],['pHead','p'],
  ['middle','bankHead'],['west','bankNorth'],['bankNorth','bankHead'],['southWest','bankSouth'],['bankSouth','bankHead'],['bankHead','stepHead'],['stepHead','stepFoot'],['stepFoot','compass'],['compass','gates'],['metro','upFoot','one way'],['upFoot','upHead','one way'],['upHead','gates','one way'],['gates','downHead','one way'],['downHead','downFoot','one way'],['downFoot','metro','one way'],
]
const ring=['north','northWest','west','middle','southWest','southBend','south','southEast','east','northEast','lobby','lobbyEast'] as const satisfies readonly Name[]

/** Asematunneli between the railway hall, the street stairs, Citycenter and the Metro. */
export const asematunneli:Passage={
  id:'asematunneli',centre:asemaPlanWorld([520,0,430]),reach:95,nodes,links,rate:.9,
  ends:{metro:.36,j:.25,q:.08,r:.08,k:.09,l:.08,p:.06},shared:'j',
  windows:[...windows.map(({at,yaw,plan:[x,z]})=>{
    const gap=(name:Name)=>Math.hypot(nodes[name][0]-at[0],nodes[name][2]-at[2])
    // The nearest place on the same side of the glass before Citycenter.
    const near=ring.filter(name=>name.startsWith('lobby')===z>704).reduce((a,b)=>gap(a)<=gap(b)?a:b)
    return {at,yaw,near,x}
  }),...lowerWindows],
  indoors:[...indoors,...lowerRooms.flatMap(room=>{
    const {staff,seats}=shopPlaces(room)
    const at=([x,z]:readonly [number,number]):Point=>[x,centralBankHead[1],z]
    return [...staff.map(s=>({...s,at:at(s.at),from:.08})),
      ...seats.map((s,i)=>({...s,at:at(s.at),from:.12+seed(31+i*7)/4294967296}))]
  })],
  blocks:[islandOutline.map(([x,z])=>{const [u,,v]=asemaPlanWorld([x,0,z]);return {u,v}})],
  posts:[...discColumns,...plainColumns].map(([x,z])=>{const [u,,v]=asemaPlanWorld([x,0,z]);return {u,v}}),
  open:onAsemaFloor,
}
