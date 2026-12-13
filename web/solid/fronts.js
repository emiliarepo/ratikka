// Reserve only the ground-floor bays occupied by real shops and entrances.
// Use the same projected bay phase as the masonry, even on a split wall.
// The low bit in houseInfo.z still means brick. The remaining 23 bits are
// exact in a flat float attribute and cover the longest furnished run.
export function occupiedBays(p,rows,cx,cz){
  if(!rows||!p.spans||p.spans>23)return 0
  let mask=0
  const pitch=(p.hi-p.lo)/p.spans
  for(const {wall:[x,z,u,v],shops,doors} of rows){
    const length=Math.hypot(u-x,v-z)
    const dx=(u-x)/length,dz=(v-z)/length
    if(Math.abs(dx*p.dx+dz*p.dz)<.999)continue
    if(Math.abs((x-cx-p.x)*dz-(z-cz-p.z)*dx)>.06)continue
    function reserve(at,half){
      const mid=((x-cx+dx*at)*p.dx+(z-cz+dz*at)*p.dz-p.lo)/pitch
      for(let i=0;i<p.spans;i++){
        if(Math.abs(i+.5-mid)<half/pitch+.44)mask|=1<<i
      }
    }
    for(const shop of shops)reserve(shop.x,shop.width/2)
    for(const door of doors)reserve(door.x,.835)
  }
  return mask
}
