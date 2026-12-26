/** Dimensional tests on a whole vertical plane. One triangle is often half
 * of a perfectly usable storey. All distances in metres, areas in m². */
export interface WallExtent {
  bottom:number
  top:number
  lo:number
  hi:number
  area:number
}

// Values match the negative houseInfo.x channels in the building shader.
export const sheet=-1
export const enclosure=-2
export const setback=1
// The ceiling of a passage and the underside of an upper floor.
export const soffit=-3
// The walls and the ceiling inside a passage at street level.
export const vault=-4
// The top of a buried storey at pavement height.
export const deck=-5

/** Return zero for the regular façade, one for a complete upper storey,
 * and a negative finish for unglazed metalwork.
 * A short, elevated wedge joins two roof slopes. A narrow, rectangular
 * enclosure near the ridge is usually a lift head or a ventilation stack.
 * Treat a full setback floor as inhabited even when it sits above a podium. */
export function roofFinish(p:WallExtent,base:number,height:number,storey:number){
  const rise=p.top-p.bottom,width=p.hi-p.lo,above=p.bottom-base
  if(height<5.5||above<Math.max(3.2,height*.52)||rise<=0||width<=0)return 0
  if(rise<Math.min(2.42,storey*.74))return sheet
  const area=rise*width
  if(p.area<area*.7&&rise<storey*1.95&&above>=height*.64)return sheet
  if(above>=height*.71&&width<=4.85&&rise<storey*1.23)return enclosure
  if(above>=height*.64&&rise>=2.55&&rise<storey*1.28&&p.area>=area*.85)return setback
  return 0
}
