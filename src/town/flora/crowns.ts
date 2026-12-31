/** All that the map plants. The number of a species is its place here. */
export const species=['birch','linden','pine','spruce','bush','grass','flower',
  'maple','oak','rowan','willow','cherry',
  // Pruned for the traffic below: the crown starts higher and is slimmer.
  'street birch','street linden','street maple','street oak'] as const
/** How wide and how high the crown of each kind is, by the row of `species`. */
interface Profile {
  width:number
  /** Where the crown begins, as a fraction of the height. */
  base:number
  trunk:number
  /** How many boughs leave the trunk, and how far each climbs to its tip. */
  boughs:number
  rise:number
  /** From 0, straight out, to 1, up first and then over. */
  arch:number
  /** How far the last shoots hang, and how long a spray is. */
  hang:number
  spray:number
}
export const broad:Profile={width:.84,base:.2,trunk:1,boughs:12,rise:.3,arch:.6,hang:.1,spray:.146}
const slim:Profile={...broad,base:.36,rise:.27,spray:.118}
export const profiles:Record<number,Profile>={
  0:{...broad,width:.64,base:.17,trunk:.7,boughs:11,rise:.27,arch:.8,hang:.6,spray:.124},
  1:broad,
  7:{...broad,width:.86,base:.18,trunk:1.15,boughs:11,rise:.34,arch:.4,hang:.02,spray:.15},
  8:{...broad,width:1.05,base:.16,trunk:1.7,boughs:10,rise:.25,arch:.2,hang:.04,spray:.155},
  9:{...broad,width:.53,base:.28,trunk:.6,boughs:11,rise:.3,arch:.7,hang:.1,spray:.095},
  10:{...broad,width:.64,base:.12,trunk:.85,boughs:12,rise:.3,arch:.9,hang:.85,spray:.13},
  11:{...broad,width:.76,base:.2,trunk:.9,boughs:11,rise:.33,arch:.4,hang:.05,spray:.13},
  12:{...slim,width:.44,trunk:.7,boughs:11,arch:.8,hang:.5,spray:.096},
  13:{...slim,width:.55},
  14:{...slim,width:.6,trunk:1.1,boughs:11,rise:.31,arch:.4,hang:.02,spray:.125},
  15:{...slim,width:.68,trunk:1.35,boughs:11,rise:.26,arch:.3,hang:.03,spray:.13}
}
/** How far a crown may reach at a height. compiler/crowns.json holds the same limits, and keeps trees clear of trains. */
export function outline(width:number,base:number,y:number){
  const t=(y-base)/(1-base)
  if(t<=0)return 0
  return .455*width*Math.min(1,(t/.34)**.6)*(t<.38?1:1-.84*((t-.38)/.62)**1.8)
}

/** How wide a pine and a spruce are for their height. */
export const evergreenWidth={2:.64,3:.5} as const
/** The same for a pine and for a spruce. */
export const evergreenOutline=(pine:boolean,y:number)=>pine
  ?.3*Math.min(1,Math.max(0,(y-.43)/.09))**.5*(1-.62*Math.max(0,(y-.58)/.42)**1.15):.246*(1-Math.min(1,y))**.86+.012
