import type {Point} from '../../parts/platforms/frame.js'

export type Deck=0|1
export type PublicDoor='A'|'B'|'C'|'D'
export type EastKey='Itis A'|'Itis B'|'Itis C'|'Itis D'|'Siili A'|'Siili B'|'Hertsi A'|'Hertsi B'|'Hertsi C1'|'Hertsi C2'
export type AccessRoute={
  key:EastKey;station:string;id:string;door:PublicDoor;deck:Deck
  outside:Point;street:Point;landing:Point;outward:number
  legs:readonly (readonly Point[])[]
  lift?:true
}
export const metres=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[2]-b[2])
export const HERTSI='1000109'
export const eastStation=(id:string)=>id===HERTSI||id==='1000110'||id==='1000111'
export function doorwayOffsets(route:AccessRoute,p:Point){
  const u=Math.sin(route.outward),v=Math.cos(route.outward),x=p[0]-route.street[0],z=p[2]-route.street[2]
  return {s:x*u-z*v,d:x*v+z*u}
}
