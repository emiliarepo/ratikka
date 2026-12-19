import {inclinedLift,inclineHalf} from '../access/inclined-lift.js'

// One of the two signed rotunda cars, on its true separate surveyed
// approach axis. Not the mall shuttle, the stairs or the adjacent car.
// AR 1335_209 OPA sheet 2 and OSM w489587015 / w489587017.
// Y follows the frozen B room / native island, not invented extra landings.
export const otavantieIncline={
  id:'w489587015',head:[-3644.2164,4.69,1120.7937],
  toe:[-3677.9991,-25,1131.7514],
  corner:[-3695.2255,1138.182],lobby:[-3694.0265,1141.471],
  // Cross inside the verified flat B apron, before the escalator toes.
  apron:[-3693.2024,1143.7251],
} as const
const {toe}=otavantieIncline
export const otavantieFirst=inclinedLift({
  ...otavantieIncline,name:'Lauttasaari B',hint:'Lauttasaari · lift B',upper:'Otavantie · Karlavägen',lower:'Laituri · Plattform',coveredHead:5.4,glazedDoors:true,
})
const {sill,strip,plan,projected,dryAt,water,create}=otavantieFirst
export const otavantieUpperPocket=strip(-2.15,sill(0)+.012,inclineHalf)
export const otavantieUpperHole=strip(sill(0)+.009,5.6,inclineHalf)
export const otavantieLowerSill=plan(sill(1)-.012,0)
export const otavantieLowerWidth=1.24
export function otavantieLowerDoorEnd([x,z]:[number,number]){
  const [s,d]=projected([x,toe[1],z])
  return Math.abs(s-sill(1))<.065&&Math.abs(d)<=otavantieLowerWidth+.03
}

export {dryAt as otavantieInclineDryAt,water as otavantieInclineSeaCut,create as createOtavantieIncline}
