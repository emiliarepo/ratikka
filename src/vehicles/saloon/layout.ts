import {initialLevel} from '../../render/levels.js'
import type {Stock} from '../stock.js'
import type {MetroStock} from '../metro-stock.js'

// From the centreline to the inside of the panel or the sill, whichever
// projects further into the seats. The glass is further out.
export const lining:Record<Stock|MetroStock,number>={
  x54:1.073,x34:1.041,valmet:1.0315,sparakoff:.9555,
  sm2:1.4385,sm4:1.4385,sm5:1.4385,sm7:1.4385,
  M100:1.42,M200:1.42,M300:1.3755,
}

// Body construction and passenger interaction share these dimensions (metres).
export const x54Ledge=1.1355
export const HOOP = { inner: 0.62, outer: 0.9, foot: 0.41, top: 1.6, bars: [0.55, 0.96, 1.39], radius: 0.0172, offset: 0.085 } as const
export const lengths = [8.8, 5.15, 6.1, 5.15, 8.8]
export const frontBogie = 4.681
/** How far the bogies are from the middle of the car. Every body but the middle one stands on one or two. */
export function x54Bogies(lengths: readonly number[]) {
  const half = lengths.reduce((sum, length) => sum + length, 0) / 2,
    inner = lengths[2] / 2 + lengths[1] / 2
  return [half - frontBogie, inner, -inner, frontBogie - half]
}
/** How strongly the saloon lamps light the seats and the people on them. */
export const lampLevel = (night = 0) => 0.19 + 0.55 * night;
export interface Opening {
  z: number
  width: number
  single?: boolean
}
export type Row = [z: number, facing: number]
export interface Door {
  section: number
  side: number
  z: number
  width: number
}
export interface Seat {
  section: number
  x: number
  z: number
  facing: number
}

export function sectionLayout(i:number, last:number, tip:number, s:number, classic:boolean) {
    const rear = i === last, end = i === 0 || rear
    const moves = s === (rear ? -1 : 1)
    const single = { z: tip + 2.344, width: 0.904, single: true };
    const double = { z: tip + 7.147, width: 1.524 };
    const openings: Opening[] =
      classic && !moves
        ? []
        : end
          ? [single, double]
          : i === 2 || classic
            ? [{ z: classic ? 0 : -s * 0.754, width: 1.53 }]
            : [];
    const rows: Row[] = end
      ? [3.316, 4.122, 5.246, 6.052].map((p, j) => [tip + p, j % 2 ? -1 : 1])
      : classic
        ? [-3.56, -2.75, -1.89, -1.105, 1.105, 1.89, 2.75, 3.56].map((p, j) => [p, j % 2 ? -1 : 1])
        : i === 2
          ? [[s * 1.977, s]]
          : [
              [-1.69, 1],
              [-0.889, -1],
              [0.889, 1],
              [1.69, -1],
            ];
    return {openings, rows}
}

// z increases from cab A to cab B. The B body is built facing the opposite way.
export const centres:number[]=[], doors:Door[]=[], seats:Seat[]=[]
let start=-lengths.reduce((sum,n)=>sum+n,0)/2
for(const [section,length] of lengths.entries()){
  const centre=start+length/2
  centres.push(centre)
  start+=length
  const sign=section===lengths.length-1?-1:1
  for(const s of [-1,1]){
    const {openings,rows}=sectionLayout(section,lengths.length-1,-length/2,s,false)
    for(const {z,width} of openings)
      doors.push({section,side:s*sign,z:centre+sign*z,width})
    for(const [z,facing] of rows)for(const x of [.495,.926])
      seats.push({section,x:x*s*sign,z:centre+sign*z,facing:facing*sign})
  }
}
seats.sort((a,b)=>a.z-b.z||a.x-b.x)

/** Fleet assigns consecutive identities to the seats, starting here. */
export const firstPassenger=(number:number)=>number*101+315

/** Which seats are taken, by the number of the car. The same people sit in a fuller car on Ultra, and more beside them. */
export function occupied(number:number,index:number){
  const code=index+171+number*101
  return ((Math.imul(Math.imul(code|0,1831565813)^0x62a55f57,0x45d9f3b)>>>0)%13111)/13111<=(initialLevel.models===2?.42:.227)
}

/** The quiet hours and the two commuting peaks, in seconds since midnight. */
export function passengerLoad(clock:number){
  const hour=clock/3600%24
  if(hour<6||hour>=22)return 0
  return hour>=7&&hour<9||hour>=15&&hour<18?2:1
}
