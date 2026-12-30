import type { Season } from './atlas.js'
import { species } from './trees.js'

export type Rgb=readonly [r:number,g:number,b:number]

// A pruned street tree has the leaves of its kind.
const name=(id:number)=>species[id].replace('street ','')
const mix=(a:Rgb,b:Rgb,t:number):Rgb=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]

// Birch, linden, pine, spruce, shrubs and grass. Real leaves are duller and yellower than one thinks.
export const palettes:Record<Season,readonly string[]> = {
  summer: ['5f743f','4f683a','586a45','435338','5a7140','84995a'],
  autumn: ['c0952c','b28a2c','525a3b','3b472d','6d6430','bb984d'],
  spring: ['8c9f40','7d9538','586142','43502f','71853a','8fb64f'],
  winter: ['988067','8c755c','505944','3d4838','836849','ac9674']
}

// Multipliers applied on top of the painted atlas cell and the per-tree light
// variation. Deterministic in the plant seed: v and w are two independent
// samples in [0,1) that choose a hue within a species and its habitat.
const trees:Record<string,Record<Season,Rgb>>={
  birch:{spring:[1.04,1.12,.84],summer:[1.02,1,.88],autumn:[1.05,1.1,.78],winter:[1.1,1.16,1.3]},
  linden:{spring:[1.04,1.1,.88],summer:[.97,.98,.88],autumn:[1.15,1.15,.9],winter:[1.1,1.16,1.3]},
  maple:{spring:[1.1,1.1,.88],summer:[.92,.96,.86],autumn:[1.5,.5,.5],winter:[1.1,1.14,1.28]},
  oak:{spring:[1,1.06,.86],summer:[.93,.94,.84],autumn:[.95,.8,.9],winter:[1.12,1.14,1.24]},
  rowan:{spring:[1.04,1.1,.9],summer:[.98,.98,.88],autumn:[1.5,.45,.7],winter:[1.1,1.14,1.28]},
  willow:{spring:[1,1.14,.82],summer:[1.06,1.06,1],autumn:[.8,1,.9],winter:[1.12,1.16,1.22]},
  cherry:{spring:[1.9,1.05,2.4],summer:[.92,.9,.88],autumn:[1.1,.9,1.2],winter:[1.1,1.14,1.28]},
  pine:{spring:[.98,1.04,.92],summer:[1.04,1,.9],autumn:[.92,.98,.95],winter:[1.02,1.04,1.06]},
  spruce:{spring:[.98,1.04,.92],summer:[.96,.96,.9],autumn:[.9,.98,.97],winter:[1.02,1.05,1.08]},
}

// Four mixes for undergrowth: park meadow, rocky shore, street bed, courtyard.
const bushes:Record<Season,readonly Rgb[]>={
  spring:[[.98,1.12,.84],[.9,1.05,.9],[1.1,1.08,.9],[1,1.1,.95]],
  summer:[[1,1,.95],[.84,.95,.85],[1.08,1,.9],[.92,1,.9]],
  autumn:[[1.12,1.06,.74],[.63,.93,.95],[1.15,.84,.83],[.76,.81,.65]],
  winter:[[.88,1,1.14],[.84,.93,1.06],[.81,.91,1.08],[.92,1,1.15]]
}
const grasses:Record<Season,readonly Rgb[]>={
  spring:[[.95,1.1,.8],[.92,1.02,.88],[.9,1.1,.86],[1,1.08,.85]],
  summer:[[1,1,.9],[1.05,1.02,.82],[.9,1,.88],[1,1.04,.9]],
  autumn:[[1.1,1,.8],[1.12,1.04,.84],[1,.92,.8],[1.12,1,.84]],
  winter:[[1,.95,.85],[1.02,.98,.9],[.96,.92,.84],[1,.96,.9]]
}
const flowers:Record<Season,readonly Rgb[]>={
  spring:[[1.05,1.05,1.05],[1.35,.9,1.15],[1.25,1.2,.7],[1.4,.8,.7]],
  summer:[[1.05,1.05,1.05],[1.3,.95,1.1],[1.2,1.15,.75],[1.4,.8,.75]],
  autumn:[[1,.95,.8],[1.1,.85,.7],[1.1,1,.7],[1,.85,.75]],
  winter:[[1,.95,.9],[.98,.94,.92],[1,.96,.9],[.96,.94,.9]]
}

export function seasonal(id:number,season:Season,seed:number):Rgb {
  const key=name(id),h=Math.imul(seed,2246822519)>>>0,v=(h>>>8&255)/256,habitat=h>>>4&3
  if(key==='bush') return bushes[season][habitat]
  if(key==='grass') return grasses[season][habitat]
  if(key==='flower') return flowers[season][habitat]
  const base=trees[key]?.[season]
  if(!base) return [1,1,1]
  // Ornamental street trees blossom in spring. Maples and limes shift hue by tree.
  if(season==='spring'&&(key==='linden'||key==='maple')&&h%7===0) return [1.7,1.05,2]
  if(season==='autumn'&&key==='maple') return mix(base,[1.4,.85,.4],v)
  if(season==='autumn'&&(key==='birch'||key==='linden')) return mix(base,[1.2,.9,.55],v*.7)
  if(season==='autumn'&&key==='oak') return mix(base,[.88,.68,.62],v)
  if(season==='summer') return mix(base,[base[0]*.93,base[1]*1.02,base[2]*.97],v)
  return base
}

/** The share of its leaves that a grown tree has in a season, and how large they are. */
export const FULL:Record<Season,readonly [share:number,size:number]>={spring:[.8,.72],summer:[1,1],autumn:[.62,1],winter:[0,1]}
const linear=(v:number)=>((v/255+.055)/1.055)**2.4
/** In autumn the top of a crown is bare first: how many times its share of leaves a tree still has low down and at the top, and between which heights. */
export const BARE_TOP={low:1.35,high:.1,from:.4,to:.98} as const
export function fullness(season:Season,height:number){
  if(season!=='autumn')return FULL[season][0]
  const {low,high,from,to}=BARE_TOP,t=Math.max(0,Math.min(1,(height-from)/(to-from)))
  return FULL.autumn[0]*(low+(high-low)*t*t*(3-2*t))
}
/** The mean colour in autumn by the kinds of `habits.ts`, for trees that turn before the eye. */
export const GOLD:readonly Rgb[]=[[.55,.36,.035],[.53,.35,.045],[.5,.2,.03],[.3,.17,.05],[.42,.33,.05],[.45,.12,.04]]
/** What is still green inside a crown in autumn. */
export const LATE:Rgb=[.075,.105,.024]
/** The colour that the leaves of a species have in the light, before the tint of the single tree. */
export function leafColour(id:number,season:Season):Rgb {
  const base=parseInt(palettes[season][name(id)==='birch'||name(id)==='willow'?0:1],16)
  return [linear(base>>16),linear(base>>8&255),linear(base&255)]
}
/** The colour of the leaves of one tree in the light. */
export function foliage(id:number,season:Season,seed:number):Rgb {
  const tint=seasonal(id,season,seed)
  // Some street trees blossom before they have leaves.
  if(season==='spring'&&tint[0]>1.5)return [.74,.52,.57]
  const [r,g,b]=leafColour(id,season)
  return [Math.min(.95,r*tint[0]),Math.min(.95,g*tint[1]),Math.min(.95,b*tint[2])]
}

// Seeded age and silhouette: young trees are slender and short, old crowns
// broaden. Returns multipliers on crown width, height and depth.
export function growth(id:number,seed:number):Rgb {
  const woody=id<4||id>=7
  const h=Math.imul(seed^0x9e3779b9,2654435761)>>>0
  const age=(h&255)/255,form=(h>>>8&255)/255,depth=(h>>>16&255)/255
  if(species[id]==='bush')return [.88+.39*form,.68+.58*age,.87+.38*depth]
  if(!woody) return [.9+.2*form,.92+.16*age,.9+.2*depth]
  return [.78+.4*age+.14*form,.9+.18*age,.78+.4*age+.14*depth]
}
