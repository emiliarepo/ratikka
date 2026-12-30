/** The same row of numbers from 0 to 1 for every seed, so that a drawing never changes. */
export function random(seed:number){
  let s=seed>>>0
  return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
}
/** Smooth value noise in 0–1, the same for every visit. */
export function drift(x:number,z:number){
  const at=(i:number,k:number)=>{
    let h=Math.imul(i,73856093)^Math.imul(k,19349663)
    h=Math.imul(h^h>>>13,1274126177)
    return ((h^h>>>16)>>>0)/4294967296
  }
  const i=Math.floor(x),k=Math.floor(z),u=x-i,v=z-k,a=u*u*(3-2*u),b=v*v*(3-2*v)
  return (at(i,k)*(1-a)+at(i+1,k)*a)*(1-b)+(at(i,k+1)*(1-a)+at(i+1,k+1)*a)*b
}
