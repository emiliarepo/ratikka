import type {Point,Station} from '../../parts/platforms/frame.js'
import {concourseFor} from '../../parts/platforms/profiles.js'
import type {FlightSpan,TicketHall,TicketHallFixture,TicketHallObstacle} from '../../parts/passage/hall.js'

export const KOIVUSAARI='1000119', LAUTTASAARI='1000118', RUOHOLAHTI='1000101'
export function isWestern(id:string){
  return id===KOIVUSAARI||id===LAUTTASAARI||id===RUOHOLAHTI
}

// Street lead, deck lead, two signed bend radii, then moving runs on each straight.
// The two Ruoholahti doors converge on the same last tangent, hall and bank.
// Koivusaari has one uninterrupted descent, not two flights in series.
// Koivusaari: OSM way 489577771, projected x/z delta from the shared
// upper comb towards the deck. The modelled slope runs at the traced
// azimuth; continuing another 5.2 m reaches the safe packed landing.
// The 2013 HKL east section shows a ~30° incline. A 30.34 m packed
// drop therefore needs 52.55 m of tangent plus 2.15 m of transitions
// and flat combs. The traced way alone is too short. See metro-west-rebuild.
export const sotkatieShaftHead:Point=[-5017.324287,.34,725.395281]
export const sotkatieShaftRun=54.7,sotkatieShaftRise=30.34
const tangent=Math.hypot(38.883,12.82)
export const sotkatieAxis=[38.883/tangent,12.82/tangent] as const
const [dirX,dirZ]=sotkatieAxis
const bx=dirZ,bz=-dirX
export function sotkatieWorld([s,h,d]:Point):Point{
  return [sotkatieShaftHead[0]+s*dirX+d*bx,sotkatieShaftHead[1]+h,sotkatieShaftHead[2]+s*dirZ+d*bz]
}
export function sotkatieLocal([x,y,z]:Point):Point{
  const a=x-sotkatieShaftHead[0],b=z-sotkatieShaftHead[2]
  return [a*dirX+b*dirZ,y-sotkatieShaftHead[1],a*bx+b*bz]
}
export const sotkatieAzimuth=Math.atan2(-dirX,dirZ)
export const sotkatieDeck=-sotkatieShaftRun-5.22,sotkatieApronEnd=sotkatieDeck-1.1

export function sotkatieSetback(station:Station){
  if(station.id!==KOIVUSAARI||station.platforms)return 0
  const overhang=(i:number)=>sotkatieLocal(station.platform[i])[0]-sotkatieApronEnd
  return Math.max(0,overhang(1),overhang(2))
}
export const sotkatieLanding=5.2
export const westernPlans={
  n4107592801:[1.65,71.05,3.8,-5.15,0,0,sotkatieShaftRun],
  n4169114696:[2.5,2.5,-6,6,13,38,0],
  n4709018766:[2.5,2.5,6,6,0,50,0],
  n2399857026:[2.5,60,-4,4,0,0,44],
  n4734044267:[2.5,60,4,4,0,0,44],
} satisfies Record<string,[number,number,number,number,number,number,number]>

// The Gyldénintie entrance drops first to the -1 ticket hall. Both runs
// occupy the same straight after the turn, with the level hall between them.
export function westernEntryStart(id:string,turnEnd:number){
  return id==='n4169114696'?turnEnd+2.5:2.5
}

export function westernHall(station:Station,activeExit:string,breaks:readonly number[],flights:readonly FlightSpan[], sharedStart?:number):TicketHall|undefined {
  const id=station.id
  if(!isWestern(id))return
  const harbour=id===RUOHOLAHTI, sea=id===KOIVUSAARI, mall=id===LAUTTASAARI&&activeExit==='B'
  const {accent,concourse}=concourseFor(id)
  const split=id===LAUTTASAARI&&!mall
  if(flights.length!==(split?2:1))return
  const start=sharedStart??(split?flights[0].s+flights[0].run:harbour||sea?breaks[4]+1:breaks[2]+1.25)
  const end=flights[flights.length-1].s
  if(end-start<8)return
  const width=sea?6.83:harbour?5.46:mall?5.96:5.74
  const fixtures:TicketHallFixture[]=[], obstacles:TicketHallObstacle[]=[]
  function place(kind:TicketHallFixture['kind'],s:number,offset:number,halfS:number,halfOffset:number){
    fixtures.push({kind,s,offset,facing:offset<0?1:-1})
    obstacles.push({s,offset,halfS,halfOffset})
  }
  // The lifts face the arriving passenger beside the bank, rather than
  // turning them away from it into a side wall of the ticket hall.
  const gate=end-(harbour?4.08:3.26)
  for(const side of [-1,1]){
    place('reader',gate,side*2.08,.24,.21)
    if(!sea)place('reader',gate,side*3.35,.24,.21)
    place('machine',start+(sharedStart===undefined?3.46:6.16)+side*.53,(width-.37)*(sea||harbour?1:-1),.51,.37)
    place('lift',end-.41,(sea?-5.04:3.86)+side*.84,.41,.83)
  }
  // Match the projecting service volume and waist-high side barriers.
  if(sea){
    obstacles.push({s:end-3.61,offset:(width+2.67)/2,halfS:3.61,halfOffset:(width-2.67)/2})
    obstacles.push({s:start+5.33,offset:-width+1.05,halfS:2.4,halfOffset:1.04})
  }
  for(const z of [-3.71,2.38])
    obstacles.push({s:(end+gate)/2,offset:z,halfS:(end-gate)/2-.38,halfOffset:.055})
  if(harbour){
    for(const d of sharedStart===undefined?[1.73,5.62,9.52]:[5.62,9.52])place('pillar',start+d,4.21,.23,.23)
    for(const d of [5.25,9.52])obstacles.push({s:start+d,offset:-width+.154,halfS:.21,halfOffset:.17})
  }
  if(mall)place('pillar',end-1.42,2.79,.4,.4)
  return {...concourse,stationId:id,nameFi:station.fi,nameSv:station.sv,activeExit,
    exits:harbour?['A','B']:[activeExit],accent,start,end,halfWidth:width,walkHalf:width-.36,
    ceiling:sea?5.42:mall?4.15:harbour?3.43:3.78,hasLift:true,hasShops:harbour||mall,
    floorTint:sea?0x9c817c:harbour?0xc1bcb3:0xe9e9e4,
    wallTint:sea?0xc2bdbb:harbour?0xe1dfd7:0xf6f8fa,fixtures,obstacles}
}
