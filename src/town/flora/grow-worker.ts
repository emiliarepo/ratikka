import {growTree,paintTree} from './nursery.js'
import {drawSheets,type Sheets} from './foliage.js'
import type {Portrait} from './portrait.js'
import type {Season} from './atlas.js'
import type {Timber} from './timber.js'

/** A tree to grow, and the season that its picture for far away shows. One that is `known` only needs the picture. */
export interface Order {id:number;form:number;season:Season;known?:Timber}
/** A tree that is ready. */
export interface Grown {id:number;form:number;tree?:Timber;picture:Portrait}
/** The pictures of all leaves, for the order `'leaves'`. */
export interface Leafy {sheets:Sheets}
self.onmessage=({data:order}:MessageEvent<Order|'leaves'>)=>{
  if(order==='leaves'){
    const sheets=drawSheets()
    self.postMessage({sheets} satisfies Leafy,{transfer:[sheets.leaves.buffer,sheets.shoots.buffer]})
    return
  }
  const {id,form,season,known}=order,tree=known??growTree(id,form),picture=paintTree(tree,id,season),given=[picture.light.buffer,picture.body.buffer]
  if(known)self.postMessage({id,form,picture} satisfies Grown,{transfer:given})
  else self.postMessage({id,form,tree,picture} satisfies Grown,{transfer:[...given,tree.position.buffer,tree.normal.buffer,tree.grain.buffer,tree.shade.buffer,...tree.rings.map(({index})=>index.buffer)]})
}
