import type {TramVoice} from './frame.js'

/** Metres of the bogies from the middle of the vehicle, for its front, its middle and its end. */
const bogies:Record<TramVoice,readonly (readonly number[])[]>={
  x54:[[12.32],[5.63,-5.63],[-12.32]],
  x34:[[9.65],[2.5,-2.5],[-9.65]],
  valmet:[[9.6],[3.2,-3.2],[-9.6]],
  sparakoff:[[3.59],[],[-3.59]],
  sm2:[[22.76],[3.86,-3.86],[-22.76]],
  sm4:[[23.09],[4.09,-4.09],[-23.09]],
  sm5:[[32.36],[17.55,0,-17.55],[-32.36]],
  sm7:[[47.78,28.96],[22.5,3.24,-3.24,-22.5],[-28.96,-47.78]],
}
const BASE=.92,WELD=38
/** Where a part of a vehicle stands, in metres ahead of its middle. */
export const partAt=(stock:TramVoice,part:number)=>[bogies[stock][0][0],0,-bogies[stock][0][0]][part]
const roll=(n:number)=>{const x=Math.sin(n*127.1+31.7)*43758.5453;return x-Math.floor(x)}

/** A place where the rail is not whole. */
export interface Gap {s:number;force:number}
/** The welds between `a` and `b`, few of which anybody notices, and what the points there add. */
function* gaps(a:number,b:number,points:readonly Gap[]):Generator<Gap>{
  for(let cell=Math.floor(a/WELD);cell<=b/WELD;cell++){
    const s=(cell+.1+.8*roll(cell))*WELD
    if(s>a&&s<=b)yield {s,force:.1+.42*roll(cell+.5)**3}
  }
  let lo=0,hi=points.length
  while(lo<hi){const mid=lo+hi>>1;if(points[mid].s>a)hi=mid;else lo=mid+1}
  for(;lo<points.length&&points[lo].s<=b;lo++)yield points[lo]
}

/** Follows one vehicle, and says which axle meets which gap in each step. Every bogie hits it in turn. */
export class Axles{
  private last=NaN
  readonly knocks:readonly [number[],number[],number[]]=[[],[],[]]
  /** Metres a second, and the direction of the front. */
  step(stock:TramVoice,s:number,speed:number,points:readonly Gap[]=[]){
    const {knocks,last}=this,way=s-last,v=Math.abs(speed)
    for(const row of knocks)row.length=0
    this.last=s
    // A jump is not a ride.
    if(!(Math.abs(way)>1e-6&&Math.abs(way)<12)||v<.3)return knocks
    const front=bogies[stock][0][0]+BASE,low=Math.min(s,last)-front,high=Math.max(s,last)+front
    for(const gap of gaps(low,high,points))for(const [part,row] of bogies[stock].entries())for(const at of row)for(const base of [BASE,-BASE]){
      const u=(gap.s-last-at-base)/way
      if(u>0&&u<=1)knocks[part].push(gap.force,u*Math.abs(way)/v)
    }
    return knocks
  }
}
