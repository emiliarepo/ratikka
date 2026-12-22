// Local leading M300 car dimensions shared by normal stock and its swept contact.
export const m300CabLayout=Object.freeze({
  floor:1.10, roof:3.36, radius:.25,
  seatTop:1.625, seatX:.27, seatZ0:-9.505, seatZ1:-8.955,
  backX:.275, backZ0:-9.03, backZ1:-8.87, backY0:1.47, backY1:2.35,
  cabX:0,cabY:2.52,cabZ:-9.36, standX:.63, standingY:2.757,
  // Plausibility fit for the real Yle leaf topology, not OEM dimensions.
  partitionZ:-8.15,left:-.33,right:.43,header:3.10,
  hingeDepth:.022,bulkDepth:.045,handleInset:.096,handleThrow:.058,fullOpen:86*Math.PI/180,
})
export const nativeWalkEyeHeight=1.657
