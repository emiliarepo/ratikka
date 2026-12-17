import type {Station} from '../stations/frame.js'
import {concourseFor} from '../stations/profiles.js'
import type {FlightSpan,TicketHall,TicketHallFixture,TicketHallObstacle} from '../passage/hall.js'

export const KOIVUSAARI='1000119', LAUTTASAARI='1000118', RUOHOLAHTI='1000101'
export function isWestern(id:string){
  return id===KOIVUSAARI||id===LAUTTASAARI||id===RUOHOLAHTI
}

// Street lead, deck lead, two signed bend radii, then moving runs on each straight.
// The two Ruoholahti doors converge on the same last tangent, hall and bank.
// Koivusaari has one uninterrupted descent, not two flights in series.
export const westernPlans={
  n4107592801:[2.5,58,4.4,-4.4,0,0,53],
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

export function westernHall(station:Station,activeExit:string,breaks:readonly number[],flights:readonly FlightSpan[]):TicketHall|undefined {
  const id=station.id
  if(!isWestern(id))return
  const harbour=id===RUOHOLAHTI, sea=id===KOIVUSAARI, mall=id===LAUTTASAARI&&activeExit==='B'
  const {accent,concourse}=concourseFor(id)
  const split=id===LAUTTASAARI&&!mall
  if(flights.length!==(split?2:1))return
  const start=split?flights[0].s+flights[0].run:harbour?breaks[4]+1:breaks[2]+1.25
  const end=sea?breaks[3]-1.6:flights[flights.length-1].s
  if(end-start<8)return
  const width=sea?4.1:harbour?5.4:mall?5.35:4.7
  const fixtures:TicketHallFixture[]=[], obstacles:TicketHallObstacle[]=[]
  function place(kind:TicketHallFixture['kind'],s:number,offset:number,halfS:number,halfOffset:number){
    fixtures.push({kind,s,offset,facing:offset<0?1:-1})
    obstacles.push({s,offset,halfS,halfOffset})
  }
  for(const side of [-1,1]){
    place('reader',end-2.22,side*2.08,.24,.21)
    if(!sea)place('reader',end-2.22,side*3.35,.24,.21)
    place('machine',start+4.4+side*.61,(width-.37)*(sea?1:-1),.51,.37)
    place('lift',end-5.3+side*.94,(width-.095)*(sea?-1:1),.87,.095)
  }
  if(harbour)for(const d of [3.6,7.26,10.08])place('pillar',start+d,4.2,.22,.22)
  if(mall)place('pillar',start+4.66,2.94,.56,.56)
  return {...concourse,stationId:id,nameFi:station.fi,nameSv:station.sv,activeExit,
    exits:harbour?['A','B']:[activeExit],accent,start,end,halfWidth:width,walkHalf:width-.36,
    ceiling:3.96,hasLift:true,hasShops:harbour||mall,
    floorTint:sea?0xc9a59a:harbour?0xd4cabc:0xd9d8d0,
    wallTint:sea?0x756365:harbour?0xe1dfd7:0xf6f8fa,fixtures,obstacles}
}
