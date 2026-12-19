import {createLiftCar} from '../access/lift-car.js'

export const hakaBStreetLift='n11230259883'
const cx=220.1341,cz=-1278.9383,depth=1.05,width=.86,door=.554
export const hakaBLevels=[5.92,.660] as const
export const hakaBHead:readonly (readonly [number,number])[]=[
  [217.04,-1273.50],[219.10,-1274.08],[221.22,-1276.61],[221.22,cz+depth],
  [219.08,cz+depth],[219.08,-1277.03],[218.29,-1275.86],[218.28,-1275.131],[217.04,-1274.75],
]
export const hakaBSlot=[
  [cx-width-.072,cz-depth-.02],[cx+width+.072,cz-depth-.02],
  [cx+width+.072,cz+depth+.02],[cx-width-.072,cz+depth+.02],
] as const

// OSM change 192045177 shows opposite doors, from the south on the
// street landing and from the north on the +0.660 ticket-hall landing.
// 2020 plan and the January 2024 B photo establish the position beside
// the fixed stair and stainless finish. Dimensions are physical game
// fits within that plotted shaft, not a statement of certified car size.
export function createHakaniemiBStreetLift(){
  return createLiftCar({cx,cz,depth,width,door,levels:hakaBLevels,upperSide:1,travel:6.05,
    name:'Hakaniemi B · street to north ticket hall',cab:'Public B lift car',hint:'Lift · entrance B',
    destinations:['To Porthaninkatu','To ticket hall']})
}
