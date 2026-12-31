/** Light the points beside a wall as the ground they belong to: leave the drop of the wall out of the slope. */
export function wallNormal(h:ArrayLike<number>,x:number,z:number):[number,number,number]{
  const n=z*193+x
  const slope=(stride:number,first:boolean,last:boolean)=>{
    const rises=[first?null:h[n]-h[n-stride],last?null:h[n+stride]-h[n]]
    const own=rises.filter(rise=>rise!==null&&Math.abs(rise)<60)
    return own.reduce<number>((sum,rise)=>sum+rise!,0)*.01/(own.length||1)
  }
  const dx=slope(1,x===0,x===192),dz=slope(193,z===0,z===192),inv=1/Math.sqrt(1+dx*dx+dz*dz)
  return [-dx*inv,inv,-dz*inv]
}
