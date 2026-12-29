import {M300_DOORS,M300_LENGTH,M300_LEAF_TRAVEL,M300_DOOR_WIDTH,m300CarCentres} from './m300/dimensions.js'
import {m300CabLayout} from './m300/cab-layout.js'

export const lineStock={M1:['M100','M300','M200'],M2:['M300']} as const
export type MetroStock=typeof lineStock[keyof typeof lineStock][number]
export type ClassicStock=Exclude<MetroStock,'M300'>

/** Seconds that the doors of every Metro train take, either way. */
export const doorSeconds=1.35
const shared={doorWidth:M300_DOOR_WIDTH,leafTravel:M300_LEAF_TRAVEL}
const caf={...shared,stock:'M300',centres:m300CarCentres,doors:M300_DOORS,length:M300_LENGTH,bogie:7.85,cab:m300CabLayout} as const

function pair(stock:ClassicStock,centres:readonly number[],length:number,bogie:number,frontDoor:number,pitch:number){
  const left=stock==='M100'
  const cabZ=left?-9.57:-9.65,shift=cabZ-m300CabLayout.cabZ
  const cab={...m300CabLayout,cabX:left?-.54:0,standX:left?.075:.63,cabZ,partitionZ:-8.65,
    seatZ0:m300CabLayout.seatZ0+shift,seatZ1:m300CabLayout.seatZ1+shift,
    backZ0:m300CabLayout.backZ0+shift,backZ1:m300CabLayout.backZ1+shift}
  const doors=centres.flatMap((centre,i)=>[-1,0,1].map(n=>centre+n*pitch+(i%2?1:-1)*(frontDoor-pitch)))
  return {...shared,stock,centres,doors,length,bogie,cab} as const
}

const fleet={
  M100:pair('M100',[-33.15,-11.05,11.05,33.15],88.4,7.5,6.30,7),
  M200:pair('M200',[-33.15,-11.15,11.15,33.15],88.6,7.85,6.05,6.85),
  M300:caf,
}
export function stockGeometry(stock:MetroStock='M300'){return fleet[stock]}
export type StockGeometry=ReturnType<typeof stockGeometry>
