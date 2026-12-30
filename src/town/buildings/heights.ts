/** How high the houses of a tile stand, in 48 by 48 squares of 4 m. */
export function skyline(pos:ArrayLike<number>,norm:ArrayLike<number>,count:number,west:number,north:number){
  const heights=new Float32Array(48*48).fill(-99),row=[0,0,0],col=[0,0,0]
  for(let i=0;i<count;i+=3){
    if(Math.abs(norm[i*3+1])<.3)continue
    let top=-Infinity
    for(let k=0;k<3;k++){
      const o=(i+k)*3
      col[k]=(pos[o]-west)/4-.5
      row[k]=(pos[o+2]-north)/4-.5
      top=Math.max(top,pos[o+1])
    }
    const [ax,bx,cx]=col,[az,bz,cz]=row,area=(bx-ax)*(cz-az)-(cx-ax)*(bz-az)
    if(!area)continue
    for(let z=Math.max(0,Math.ceil(Math.min(az,bz,cz)));z<=Math.min(47,Math.max(az,bz,cz));z++)
      for(let x=Math.max(0,Math.ceil(Math.min(ax,bx,cx)));x<=Math.min(47,Math.max(ax,bx,cx));x++){
        const u=((x-ax)*(cz-az)-(cx-ax)*(z-az))/area,v=((bx-ax)*(z-az)-(x-ax)*(bz-az))/area
        if(u>=0&&v>=0&&u+v<=1)heights[z*48+x]=Math.max(heights[z*48+x],top)
      }
  }
  return heights
}

/** The same for places far away, in whole metres rounded down. */
export const lowSkyline=(...from:Parameters<typeof skyline>)=>Int8Array.from(skyline(...from),y=>Math.min(127,Math.floor(y)))
