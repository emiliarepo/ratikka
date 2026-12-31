import {initialLevel} from '../../render/levels.js'

type Tint=readonly [r:number,g:number,b:number]
/** What a street lamp sends out, before the warm tint that all of them get: a warm diode or a cold one. */
const WARM:Tint=[.95,.92,.88],COLD:Tint=[.82,1.02,1.42]
/** The metres along which one street keeps its kind of lamp. */
const ROUND=260
const chance=(i:number,k:number)=>{
  let h=Math.imul(i,0x27d4eb2f)^Math.imul(k,0x165667b1)
  h=Math.imul(h^h>>>15,0x85ebca6b)
  return ((h^h>>>13)>>>0)/4294967296
}
/** The city has changed the lamps of its streets to diodes, some parts to warm ones and others to cold ones. A part ends in the middle of a street, so its
 * colours have to be close: with sodium lamps among them half a junction was mustard yellow and the other half white. The lamps on paths are amber still. */
export function lampTint(x:number,z:number):Tint{
  if(initialLevel.detail<2)return WARM
  // The nearest of some scattered middles, so that no straight line runs through the city.
  const i=Math.floor(x/ROUND),k=Math.floor(z/ROUND)
  let best=Infinity,own=0
  for(let a=i-1;a<=i+1;a++)for(let b=k-1;b<=k+1;b++){
    const u=(a+chance(a,b))*ROUND-x,v=(b+chance(b+911,a))*ROUND-z,d=u*u+v*v
    if(d<best){best=d;own=chance(a+37,b-53)}
  }
  return own>=.3&&own<.56?COLD:WARM
}
