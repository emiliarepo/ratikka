/** The light that a picture shall have in its middle, and how much of the way to it a camera goes. A night stays darker than a day. */
const MIDDLE=.36,GOES=.6
/** A camera opens and closes no further than this. */
const LEAST=.4,MOST=6

/** How far a camera would open for what its light meter read, and the light that usually falls there. The meter has four numbers for each point: the light that
 * comes from there, the light that falls there, the paint, and the metres, which are below zero for the sky. */
export function opened(read:Float32Array){
  let light=0,falls=0,n=0
  for(let i=0;i<read.length;i+=4)if(read[i+3]>=0){
    light+=Math.log(Math.max(read[i],1e-4))
    falls+=Math.log(Math.max(read[i+1],1e-4))
    n++
  }
  if(!n||!Number.isFinite(light+falls))return {gain:1,falls:0}
  return {gain:Math.min(MOST,Math.max(LEAST,(MIDDLE/Math.exp(light/n))**GOES)),falls:Math.exp(falls/n)}
}
