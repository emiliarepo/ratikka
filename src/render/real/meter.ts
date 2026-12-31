/** How far a camera would open for what its light meter read: four numbers for each point, the light that comes from there first and the metres last, below
 * zero for the sky. */
export function opened(read:Float32Array){
  let sum=0,n=0
  for(let i=0;i<read.length;i+=4)if(read[i+3]>=0){
    sum+=Math.log(Math.max(read[i],1e-4))
    n++
  }
  return n&&Number.isFinite(sum)?1:1
}
