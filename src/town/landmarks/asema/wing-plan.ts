/**
 * The ground floor of the west wing of Helsinki Central, in the frame of `hall-plan.ts`: `u` east and `v` south, in metres.
 * The walls and doors between v -77 and -182 follow the station's own letting plan, fitted to the doors in OpenStreetMap.
 * docs/sources.md says which rooms are certain, estimated or invented.
 */
export interface Area {u0:number;u1:number;v0:number;v1:number}
export const area=(u0:number,u1:number,v0:number,v1:number):Area=>({u0,u1,v0,v1})
/** Street doors. People walk through `half` metres to each side; the floor there is level with the street outside. */
export interface HallDoor {id:string;along:'u'|'v';at:number;half:number;from:number;to:number;floor:number;outside:number}
/** Bays of the fronts with rooms behind them: windows and doors to the platforms, windows to Elielinaukio, and doors at the ends. */
export const eastBays={windows:[-80.1,-83.63,-87.16,-90.69,-94.22,-101.28,-104.81,-133.05,-136.58,-140.11].map(v=>v+.005),doors:[-118.93,-122.46]} as const
export const squareBays=[-93.25,-88.9,-84.54,-80.18,-148.05] as const
export const squareDoors=[-118.79,-122.69] as const
export const northBays=[-168.6,-176.4] as const
/** Head of the gateway in the front. */
export const gateHead=7.2

/** An opening in a wall between two rooms, with its middle, half its width, and how far it reaches into both rooms. */
export interface Gap {along:'u'|'v';at:number;half:number;from:number;to:number;
  /** Metres from the floor to the lintel. */
  head?:number;
  /** Sliding doors in a wall of glass, or shut leaves of oak beside those that stand open. */
  leaves?:'glass'|'oak'}

/** The floor of the wing lies a hand's breadth over the street, and its north end is level with the platforms. */
export const wingFloor=4.2,endFloor=4.1
/** Inner faces of the outer walls, and of the hallway between the rooms. */
const west=-103.2,east=-82.7,left=-94.5,right=-90.85,inner=-94.75,outer=-90.6
/** Ceilings: the hallway and its rooms, the west hall, the gateway, the north hall. */
export const wingTop={rooms:8.4,hall:13.4,gate:7.5,end:10.4} as const

export const wing={
  /** Postihalli: from the long hall to the gateway. */
  post:area(left,right,-68.6,-51.6),
  /** Postitunneli, the open gateway from Elielinaukio to the platforms. */
  gate:area(-104.05,-82,-72.35,-68.85),
  porchSouth:area(left,right,-76.9,-72.6),
  /** Kauppakuja, the shopping hallway, in two halves. */
  south:area(left,right,-114.1,-77.2),
  hall:area(-102.9,-87.2,-128.7,-114.1),
  porchEast:area(-86.7,east,-124.6,-116.8),
  north:area(left,right,-163.1,-128.7),
  porchNorth:area(left,right,-166.1,-163.3),
  end:area(-102.7,-91.1,-181.6,-166.8),
  bar:area(west,inner,-98.5,-77.2),
  services:area(west,inner,-113.7,-99.2),
  travel:area(outer,east,-95.6,-77.2),
  alcove:area(right,-87.6,-98.7,-95.9),
  museum:area(outer,east,-107.4,-98.95),
  pharmacy:area(outer,east,-143.2,-129),
  cafe:area(west,inner,-150.7,-143.9)
} as const
/** Panes of the rooms towards the hallway. */
export const wingPanes={
  west:[[-91.4,-84.4],[-80.4,-77.7],[-150.3,-149.1],[-145.5,-144.3]],
  east:[[-95.2,-88.3],[-84.5,-77.7],[-106.9,-105],[-101.4,-99.4],[-142.8,-138],[-134,-129.5]]
} as const
/** Shops that people see into and do not enter. */
export const wingShops={
  lunch:area(west,inner,-68.3,-58.7),kiosk:area(outer,east,-68.3,-54.4),
  repairs:area(outer,east,-150.6,-143.8),gifts:area(outer,east,-162.8,-151),books:area(west,inner,-162.8,-151)
} as const
/** The way down to the underpass. It belongs to `central-passage.ts`, which hands people over at its south edge. */
export const underpassWay=area(-97.2,-92.9,-181.5,-169.6)

const middle=(left+right)/2
export const wingGaps:readonly Gap[]=[
  {along:'v',at:middle,half:(right-left)/2,from:-52,to:-51.2,head:4.2},
  // Sliding doors on both sides of the gateway.
  {along:'v',at:middle,half:1.3,from:-69.2,to:-68.2,head:2.75,leaves:'glass'},{along:'v',at:middle,half:1.3,from:-73,to:-72,head:2.75,leaves:'glass'},
  {along:'v',at:middle,half:1.55,from:-77.6,to:-76.5,head:2.9,leaves:'oak'},
  {along:'v',at:middle,half:(right-left)/2,from:-114.5,to:-113.7,head:4},{along:'v',at:middle,half:(right-left)/2,from:-129.1,to:-128.3,head:4},
  {along:'v',at:middle,half:1.55,from:-163.7,to:-162.7,head:2.9,leaves:'oak'},{along:'v',at:middle,half:1.55,from:-167.2,to:-165.7,head:2.9,leaves:'oak'},
  ...[-118.93,-122.46].map((at):Gap=>({along:'u',at,half:1.05,from:-87.6,to:-86.3,head:3,leaves:'oak'})),
  {along:'u',at:-94,half:2.2,from:-95.1,to:-94.1},{along:'u',at:-82.4,half:1.6,from:-95.1,to:-94.1},
  {along:'u',at:-112.1,half:1.25,from:-95.1,to:-94.1},{along:'u',at:-147.3,half:1.4,from:-95.1,to:-94.1},
  {along:'u',at:-86.4,half:1.5,from:-91.25,to:-90.2},{along:'u',at:-97.3,half:1.4,from:-90.95,to:-90.7},
  {along:'u',at:-103.2,half:1.5,from:-91.25,to:-90.2},{along:'u',at:-136,half:1.6,from:-91.25,to:-90.2}
]
export const wingDoors:readonly HallDoor[]=[
  ...squareDoors.map((at,i):HallDoor=>({id:'square-'+i,along:'u',at,half:.95,from:-102.5,to:-105.6,floor:wingFloor,outside:-104.3})),
  ...eastBays.doors.map((at,i):HallDoor=>({id:'track-'+i,along:'u',at,half:.95,from:-83.1,to:-81.3,floor:wingFloor,outside:-82})),
  ...northBays.flatMap((at,i):HallDoor[]=>[
    {id:'north-square-'+i,along:'u',at,half:.95,from:-102.2,to:-104.6,floor:endFloor,outside:-103.6},
    {id:'north-track-'+i,along:'u',at,half:.95,from:-91.6,to:-89.5,floor:endFloor,outside:-90.2}])
]
/** Wavy oak benches under the city murals of the hallway. */
export const wingBenches:readonly Area[]=[area(left+.03,left+.6,-106.4,-102.8),area(left+.03,left+.6,-142.9,-139.3),area(left+.03,left+.6,-138.7,-135.1)]
/** Two round columns stand in the west hall. */
export const wingColumns=[[-91.8,-118.1],[-91.8,-124.5]] as const

const covers=({u0,u1,v0,v1}:Area,u:number,v:number)=>u>=u0&&u<=u1&&v>=v0&&v<=v1
/** Floor of the wing, for `from`, the height where the hallway leaves the long hall. */
export function wingHeight(v:number,from:number){
  if(v>-56)return from+(wingFloor-from)*Math.min(1,(-51.6-v)/4.4)
  if(v>-163.3)return wingFloor
  return wingFloor+(endFloor-wingFloor)*Math.min(1,(-163.3-v)/2.8)
}
export const inWing=(u:number,v:number)=>v<=-51.6&&v>-183&&u>-107&&u<-81
export const inGate=(u:number,v:number)=>covers(wing.gate,u,v)
export const overUnderpass=(u:number,v:number,edge=0)=>u>underpassWay.u0-edge&&u<underpassWay.u1+edge&&v>underpassWay.v0-edge&&v<underpassWay.v1
