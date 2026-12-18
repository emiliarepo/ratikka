// Game-space fit of the documented railway south arch. The two OSM
// entrance nodes mark real railway leaves, neither is a separate Metro
// staircase or a step-free route. The same selected leaves are opened in
// the procedural façade and claimed by the J vestibule.
const c=Math.cos(.052),s=Math.sin(.052)
export const railFrontage={
  origin:[-200,0,-100] as const,
  rotation:.052,
  face:-.68,
  floor:4.15,
  leafHalf:.77,
  archCenter:-47.5,
  leaves:[{id:'n315279614',x:-50.54,side:'west'},{id:'n315279616',x:-42.74,side:'east'}] as const,
  outward:[s,c] as const,
}
export const railFrontWorld=([x,y,z]:readonly [number,number,number]):[number,number,number]=>
  [x*c+z*s-200,y,-x*s+z*c-100]
export const railFrontLocal=([x,y,z]:readonly [number,number,number]):[number,number,number]=>
  [(x+200)*c-(z+100)*s,y,(x+200)*s+(z+100)*c]
