import {floorHeight,stalls,rooms,type Stall} from '../../town/landmarks/asema/hall-plan.js'
import * as has from './hall-furniture.js'
import {at,dice,fit,type Facing} from './hall-kit.js'
import {chargingShelf,florist,floristBuckets,luggageCarts,pram,ringBench,rucksack,stationClock,ticketIsland} from './hall-things.js'
import type {StationBatch} from './station-batch.js'

/** Half the side of the clock, and the height of the middle of its faces. */
export const clock={half:.376,high:3.47,wide:.62} as const
/** The way that the machine has come: it stands at the near end and leaves the floor wet behind it. */
export const washed={from:-25.9,to:-16.6,v:-44.4,wide:.78} as const

/** What stands on the open floor of the long hall and of the west end, by the plan that also keeps walkers away from it. */
export function furnishFloor(m:StationBatch){
  const inks=[0x7c2f35,0x2f4a63,0x3f4a3a,0x8a6a3a,0x4a3f5c,0x1f2a33],put=(u:number,v:number,yaw:number|Facing=0)=>fit(m,u,v,floorHeight(u),yaw)
  function draw({kind,u0,u1,v0,v1}:Stall,seed:number){
    const u=(u0+u1)/2,v=(v0+v1)/2,d=dice(900+seed)
    if(kind==='rows'){
      has.hallBench(put(u,v+.36,'south'),u1-u0,900+seed);has.hallBench(put(u,v-.36,'north'),u1-u0,930+seed)
      // What people have put down while they wait.
      const s=seed%2?1:-1
      has.wheeledCase(put(u+s*1.02+.42*s,v+1.02,'south'),0,0,d.pick(inks),seed%3?.62:.5);rucksack(put(u-s*.5,v+.95,.4*s),0,0,0,d.pick(inks))
      if(seed%3===0)rucksack(put(u+.52*s,v-.5,'north'),0,.475,0,d.pick(inks))
      else has.wheeledCase(put(u-s*1.1,v-.9,'north'),0,0,d.pick(inks),.55)
      if(seed%3===1)for(const k of [0,1])m.axis(...flat(u-.5*s+k*.012,v+.5,floorHeight(u)+.484+k*.006,.3,.38,k?0xe6e1d4:0xd9d3c4))
    }else if(kind==='ring')ringBench(put(u,v),71)
    else if(kind==='bins')has.bin(put(u,v,v< -49?'south':'north'),'sorted')
    else if(kind==='florist'){florist(put(u,v,'north'),73);floristBuckets((yaw,out)=>put(u+out*Math.sin(yaw),v+out*Math.cos(yaw),yaw),74)}
    else if(kind==='clock')stationClock(put(u,v))
    else if(kind==='machines')ticketIsland(put(u,v,'north'),(_,x)=>has.machine(put(u-x,v-.02,'north'),x>1?0x1f4f7a:0x2f7d56,x>1?'cash':'tickets',80+Math.round(x*10)))
    else if(kind==='carts')luggageCarts(put(u,v),5)
    else if(kind==='washer')has.floorWasher(put(u,v,'west'))
  }
  for(const [i,s] of stalls.entries())draw(s,i)
  has.wetFloor(put(-23.2,-45.05,.5));has.wetFloor(put(-17.6,-45,-.3))
  // The long wall of the west end below its pictures, and the one across.
  const {west}=rooms
  has.lockers(put(-84.72,west.v1-.42,'north'),4,90)
  chargingShelf(put(-87.6,west.v0+.2,'south'),2.3)
  pram(put(-91.75,west.v1-.62,2.5),0x3c4f5e);rucksack(put(-90.1,west.v1-1.25,'north'),0,0,0,0x8a6a3a)
  has.wheeledCase(put(-98.6,west.v0+1.3,'south'),0,0,0x3f4a3a,.58);rucksack(put(-101.2,west.v0+1.25,.3),0,0,0,0x7c2f35)
}
/** A sheet of paper that lies flat. */
function flat(u:number,v:number,h:number,w:number,d:number,ink:number){
  const [x,,z]=at(u,v,0)
  return [{x,y:0,z,tx:-Math.sin(.052),tz:-Math.cos(.052)},0,h,0,w,.004,d,ink] as const
}
