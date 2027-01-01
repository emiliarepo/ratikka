/** The lamps and the sun of the city are balanced for the eye already. So a camera opens by `OPEN` where the usual light is `USUAL`, and a little less at
 * night, which stays darker than a day. */
const OPEN=1.5,USUAL=.12,GOES=.1
/** One point in twenty may be brighter than this, as snow in the sun or a lit tram would burn out. */
const BRIGHT=1.6
/** A white room full of lamps gives no more than this on average, or its walls would be as flat as paper. A lake at noon comes to .29. */
const FULL=.3
/** In a lit room the eye of the game has opened for its lamps already, and the photograph goes by it. */
const INDOORS=1.1
/** A camera opens and closes no further than this. */
const LEAST=.4,MOST=2

/** How far a camera would open for what its light meter read, and the light that usually falls there. The meter has four numbers for each point: the light that
 * comes from there, the light that falls there, the paint, and the metres, which are below zero for the sky. */
export function opened(read:Float32Array,/** How far the eye is in a lit room. */room=0){
  let light=0,falls=0,n=0
  const all:number[]=[]
  for(let i=0;i<read.length;i+=4)if(read[i+3]>=0){
    light+=Math.log(Math.max(read[i],1e-4))
    falls+=Math.log(Math.max(read[i+1],1e-4))
    all.push(read[i])
    n++
  }
  if(!n||!Number.isFinite(light+falls))return {gain:1,falls:0}
  const high=all.sort((a,b)=>a-b)[Math.floor(n*.95)]
  const mean=Math.exp(light/n),wide=OPEN*(mean/USUAL)**GOES
  return {gain:Math.max(LEAST,Math.min(MOST,BRIGHT/Math.max(high,1e-4),FULL/mean*(1-room)+INDOORS*room,wide+(INDOORS-wide)*room)),falls:Math.exp(falls/n)}
}
