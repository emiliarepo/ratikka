/** The same row of numbers from 0 to 1 for every seed, so that a drawing never changes. */
export function random(seed:number){
  let s=seed>>>0
  return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
}
