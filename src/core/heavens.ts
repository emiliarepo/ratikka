/* Where the stars and the moon stand over Helsinki. Directions are those of the city: x to the east, y up and z to the south. */

type V3=readonly [number,number,number]
const RAD=Math.PI/180,LATITUDE=60.17*RAD,EAST=24.94
const sine=(degrees:number)=>Math.sin(degrees*RAD),cosine=(degrees:number)=>Math.cos(degrees*RAD)
/** Days since noon of 1 January 2000, universal time. */
export const daysAt=(utc:number)=>utc/864e5-10957.5
/** How far the sky has turned, in radians: the right ascension that stands in the south. */
export const turnOf=(days:number)=>(((280.46062+360.98564737*days+EAST)%360+360)%360)*RAD

/** A direction among the stars, on the way from the middle of the earth to right ascension `ra` and declination `dec` in radians. */
export const starWay=(ra:number,dec:number):V3=>[Math.cos(dec)*Math.cos(ra),Math.cos(dec)*Math.sin(ra),Math.sin(dec)]
/** The same direction over the city once the sky has turned so far. */
export function overCity([x,y,z]:V3,turn:number):V3{
  const across=x*Math.cos(turn)+y*Math.sin(turn),past=x*Math.sin(turn)-y*Math.cos(turn)
  return [-past,Math.sin(LATITUDE)*z+Math.cos(LATITUDE)*across,Math.sin(LATITUDE)*across-Math.cos(LATITUDE)*z]
}
/** The way to the moon among the stars, to about a third of a degree (Astronomical Almanac, low precision). */
export function moonWay(days:number):V3{
  const t=days/36525
  const along=218.32+481267.881*t+6.29*sine(135+477198.87*t)-1.27*sine(259.3-413335.36*t)+.66*sine(235.7+890534.22*t)
    +.21*sine(269.9+954397.74*t)-.19*sine(357.5+35999.05*t)-.11*sine(186.5+966404.03*t)
  const off=5.13*sine(93.3+483202.02*t)+.28*sine(228.2+960400.89*t)-.28*sine(318.3+6003.15*t)-.17*sine(217.6-407332.21*t)
  const x=cosine(off)*cosine(along),y=cosine(off)*sine(along),z=sine(off),tilt=23.439
  return [x,y*cosine(tilt)-z*sine(tilt),y*sine(tilt)+z*cosine(tilt)]
}
