import {asematunneliColumn,kompassMesh,secondaryBeam} from './kompass-atrium.js'
import {centralBankAt,centralBankHead,centralBankRun,centralBankWorld} from './bank-frame.js'
import {balconyRail,type balconyTiles} from './paving.js'
import type {concourseSigns} from '../../parts/access/concourse-signs.js'
import type {Batch,Point} from '../../parts/platforms/frame.js'

export type Rect=readonly [x0:number,x1:number,z0:number,z1:number]
type XZ=readonly [number,number]

// One open floor joins A, O, Sokos, B and the balconies around Kompassitaso.
// Every room and the bank read this plan, so none closes an edge that another
// room continues. Widths are fits. The openness follows HSL's station map and
// the operator's photographs of the Compass level.
export const hallLevel=-.8
/** East side of the walkway from A to B. */
const seam=-314.22
/** Lips of the two banks down to Kompassitaso, on their well sides. */
export const northWell={x:-311.03,far:-72.06,near:-68.37}
export const southWell={x:-311.85,near:-51.46,far:-47.80}
const deckHalf=7.83,deckWest=-313.55,deckEast=centralBankRun-.34
export const eastDoorway={x:-309.1,north:-75.12,south:northWell.far}
export const southDoorway={x:-310,north:-47.02,south:-42.45}

export const hallNorth:readonly Rect[]=[
  [-318.7,-312.55,-76.05,-75.12],
  [seam,eastDoorway.x,eastDoorway.north,northWell.far],
  [-318.7,seam,-75.12,-72.6],
]
export const hallLiftLobby:Rect=[-320.60,-318.7,-85.31,-72.6]
export const hallSouth:Rect=[seam,southDoorway.x,southWell.far,-40.87]
/** The south balcony's shops end beside B's flight, so its foot opens straight onto the balcony. */
export const southShops:XZ=[-305.16,-42.675]
export const hallSouthCorner:readonly [XZ,XZ,XZ,XZ]=[[southDoorway.x,southDoorway.south],southShops,[southShops[0],-40.87],[southDoorway.x,-40.87]]
export const hallSouthCornerBounds:Rect=[southDoorway.x,southShops[0],southShops[1],-40.87]
/** Floor of the hall, apart from the bank's deck and B's own gallery. */
export const hallRects:readonly Rect[]=[
  ...hallNorth,
  [-317.14,seam,-72.6,-48.45],
  [seam,northWell.x,northWell.far,-68.96],
  [seam,deckWest,-68.96,-51.45],
  [seam,southWell.x,-51.45,southWell.far],
]
const deckEdge=(x:number,k:number):XZ=>{
  const [u,,z]=centralBankWorld([centralBankAt(x,k*deckHalf),0,k*deckHalf])
  return [u,z]
}
const deckCorner=(k:number):XZ=>{
  const [x,,z]=centralBankWorld([deckEast,0,k*deckHalf])
  return [x,z]
}
// The bank's deck is square to the bank, the rooms to the street grid.
const shoulders:readonly (readonly XZ[])[]=[
  [[deckWest,-68.96],[northWell.x,-68.96],deckEdge(northWell.x,-1),deckEdge(deckWest,-1)],
  [deckEdge(deckWest,1),deckEdge(southWell.x,1),[southWell.x,-51.45],[deckWest,-51.45]],
]
const deck:readonly XZ[]=[deckEdge(deckWest,-1),deckCorner(-1),deckCorner(1),deckEdge(deckWest,1)]
export const hallDeck={half:deckHalf,west:deckWest,east:deckEast,
  /** Where the side rails start, past the open lip of each bank. */
  railFrom:(k:number)=>centralBankAt((k<0?northWell:southWell).x,k*deckHalf)}

const within=(p:readonly XZ[],x:number,z:number)=>p.every(([a,b],i)=>{
  const [c,d]=p[(i+1)%p.length]
  return (c-a)*(z-b)-(d-b)*(x-a)>=-1e-6
})
const floors=[...hallRects,hallSouth,hallLiftLobby]
export function inWestHall(x:number,z:number){
  return floors.some(([a,b,c,d])=>x>=a&&x<=b&&z>=c&&z<=d)||
    [...shoulders,deck,hallSouthCorner].some(p=>within(p,x,z))
}
export const inHallSouthCorner=(x:number,z:number)=>within(hallSouthCorner,x,z)
/** Floor under feet that straddle two rooms' meshes. */
export function westHallSupport([,y]:Point,x:number,z:number){
  if(Math.abs(y-hallLevel)>.2)return
  if(inWestHall(x,z)||x>eastDoorway.x&&x<eastDoorway.x+.24&&z>eastDoorway.north&&z<eastDoorway.south||
    x>southDoorway.x&&x<southShops[0]&&inHallSouthCorner(x,z+.24))return hallLevel
}
/** An edge the hall leaves open: more floor, an escalator lip, a doorway or a rail. */
export function hallEdgeOpen(x:number,z:number){
  return inWestHall(x,z)||
    z<-76.05&&x>-318.7&&x<-312.55||
    x>eastDoorway.x&&x<eastDoorway.x+.1&&z>eastDoorway.north&&z<eastDoorway.south||
    x>northWell.x&&x<eastDoorway.x&&z>northWell.far&&z<-68.96||
    x>southWell.x&&x<southDoorway.x&&z>-51.45&&z<southWell.far
}
/** Rooms with their own low ceiling. The rest stands under the Compass coffers. */
export const hallHasLowCeiling=(x:number,z:number)=>x<seam||z<northWell.far

export function finishWestHall(art:Batch,glass:Batch,tiles:ReturnType<typeof balconyTiles>,ceiling:number,signs:ReturnType<typeof concourseSigns>){
  const up=([x,z]:XZ,h=0):Point=>[x,hallLevel+h,z]
  for(const [a,b,c,d] of shoulders){
    tiles.floor.quad(up(a),up(b),up(c),up(d),0xe4e1df)
    art.quad(up(a,-.24),up(b,-.24),up(c,-.24),up(d,-.24),0x6a6561)
  }
  // The rooms' floors meet on different meshes. Back each seam, so no dark
  // specks show through between them.
  for(const [a,b] of [
    [[deckWest,-68.96],[deckWest,-51.45]],
    [deckEdge(deckWest,-1),deckEdge(northWell.x,-1)],[deckEdge(deckWest,1),deckEdge(southWell.x,1)],
    [[seam,-68.96],[northWell.x,-68.96]],[[seam,-51.45],[southWell.x,-51.45]],
    [[seam,southWell.far],[southWell.x,southWell.far]],
    [[eastDoorway.x,eastDoorway.north],[eastDoorway.x,eastDoorway.south]],
  ] as const){
    const n=Math.hypot(b[0]-a[0],b[1]-a[1]),u=(b[1]-a[1])*.06/n,v=(a[0]-b[0])*.06/n
    const side=(p:XZ,k:number)=>up([p[0]+k*u,p[1]+k*v],-.012)
    tiles.floor.quad(side(a,-1),side(b,-1),side(b,1),side(a,1),0xe4e1df)
  }
  // Beside the street flight, whose own walls stand inside the room.
  for(const [a,b] of [[-318.7,-318.3],[-312.75,-312.55]] as const)
    art.quad(up([a,-76.05]),up([b,-76.05]),up([b,-76.05],ceiling),up([a,-76.05],ceiling),0x8f7364,[.56,.56,.9,.9])
  const {x:n}=northWell,{x:s}=southWell,mouth=southDoorway
  // Keep the end posts out of the walkway past the lips.
  const post=.06
  const rails:readonly (readonly [XZ,XZ])[]=[
    [[n+post,northWell.far],[eastDoorway.x,northWell.far]],
    [[n,northWell.near],deckEdge(n,-1)],
    [deckEdge(s,1),[s,southWell.near]],
    [[s+post,southWell.far],[mouth.x,southWell.far]],
    [[mouth.x,southWell.far],[mouth.x,mouth.north]],
  ]
  for(const [a,b] of rails){
    balconyRail(art,glass,up(a),up(b))
    art.quad(up(a,-.24),up(b,-.24),up(b),up(a),0x806454,[.6,.6,.9,.9])
  }
  // Close the step between the low ceilings and the coffers above the hall.
  const coffer=3.26
  const fascia=(a:XZ,b:XZ,low=ceiling)=>
    art.quad(up(a,low),up(b,low),up(b,coffer),up(a,coffer),0x9c8e7b,[.7,.7,.95,.95])
  const roofEdge=(z:number):XZ=>{
    const near=centralBankWorld([centralBankRun-8.6,0,-12]),far=centralBankWorld([centralBankRun-8.6,0,12])
    return [near[0]+(far[0]-near[0])*(z-near[2])/(far[2]-near[2]),z]
  }
  const north=roofEdge(northWell.far),south=roofEdge(southWell.far)
  art.quad(up([seam,north[1]],ceiling),up(north,ceiling),up(south,ceiling),up([seam,south[1]],ceiling),0x6a6561)
  fascia(north,south)
  fascia([seam,northWell.far],[eastDoorway.x,northWell.far])
  fascia([seam,southWell.far],[mouth.x,southWell.far])
  fascia([mouth.x,southWell.far],[mouth.x,mouth.north])
  asematunneliColumn(art,up([mouth.x+.4,mouth.north+.42]),2.88,16)
  for(const [x,z] of [[-307.6,-66.85],[-306.9,-56]]){
    art.box(x,hallLevel,z,.16,2.13,1.42,0x202226)
    art.box(x,hallLevel,z,.35,.1,1.54,0x48484a)
    for(const k of [-1,1]){
      const at:XZ=[x+k*.086,z]
      signs.face(at,[-k,0],hallLevel+1.58,1.33,.51,'platform')
      signs.face(at,[-k,0],hallLevel+1.08,1.33,.44,['A','Asema-aukio','Stationsplatsen',k<0?'←':'→'])
      signs.face(at,[-k,0],hallLevel+.6,1.33,.44,['B','Kaivopiha','Brunnsgården',k<0?'→':'←'])
    }
  }
  // Both north rods sit on the same beam. The south pair hangs inside two coffers.
  for(const [z,underside] of [[-65.2,secondaryBeam],[-54.4,kompassMesh]])
    signs.hanging([-309,z],[1,0],hallLevel,3.54,'platform','name',centralBankHead[1]+underside-hallLevel)
}
