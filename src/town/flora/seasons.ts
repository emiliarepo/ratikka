import type { Season } from './atlas.js'
import { species } from './trees.js'

export type Rgb=readonly [r:number,g:number,b:number]

// A pruned street tree has the leaves of its kind.
const name=(id:number)=>species[id].replace('street ','')
const mix=(a:Rgb,b:Rgb,t:number):Rgb=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]

// Multipliers applied on top of the painted atlas cell and the per-tree light
// variation. Deterministic in the plant seed: v and w are two independent
// samples in [0,1) that choose a hue within a species and its habitat.
const trees:Record<string,Record<Season,Rgb>>={
  birch:{spring:[1.04,1.12,.84],summer:[1.12,.98,.88],autumn:[1.05,1.1,.78],winter:[1.1,1.16,1.3]},
  linden:{spring:[1.04,1.1,.88],summer:[1.03,.91,.9],autumn:[1.15,1.15,.9],winter:[1.1,1.16,1.3]},
  maple:{spring:[1.1,1.1,.88],summer:[.96,.87,.86],autumn:[1.5,.5,.5],winter:[1.1,1.14,1.28]},
  oak:{spring:[1,1.06,.86],summer:[.9,.84,.82],autumn:[.95,.8,.9],winter:[1.12,1.14,1.24]},
  rowan:{spring:[1.04,1.1,.9],summer:[1.05,.93,.9],autumn:[1.5,.45,.7],winter:[1.1,1.14,1.28]},
  willow:{spring:[1,1.14,.82],summer:[1.12,1.02,.98],autumn:[.8,1,.9],winter:[1.12,1.16,1.22]},
  cherry:{spring:[1.9,1.05,2.4],summer:[.9,.86,.95],autumn:[1.1,.9,1.2],winter:[1.1,1.14,1.28]},
  pine:{spring:[.98,1.04,.92],summer:[1.03,.91,.96],autumn:[.92,.98,.95],winter:[1.12,1.04,1.16]},
  spruce:{spring:[.98,1.04,.92],summer:[.99,.89,.98],autumn:[.9,.98,.97],winter:[1.1,1.05,1.2]},
}

// Four mixes for undergrowth: park meadow, rocky shore, street bed, courtyard.
const bushes:Record<Season,readonly Rgb[]>={
  spring:[[.98,1.12,.84],[.9,1.05,.9],[1.1,1.08,.9],[1,1.1,.95]],
  summer:[[1,1,.95],[.78,.92,.85],[1.05,.85,1.18],[.92,1,.9]],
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
