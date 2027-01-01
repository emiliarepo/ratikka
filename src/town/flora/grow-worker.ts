import {growTree,paintTree} from './nursery.js'
import {drawSheets,drawShrubs,type Sheets} from './foliage.js'
import type {Portrait} from './portrait.js'
import type {Season} from './atlas.js'
import type {Timber} from './timber.js'

/** A tree to grow, and the season that its picture for far away shows. One that is `known` only needs the picture. */
export interface Order {id:number;form:number;season:Season;/** As Ultra has it. */deep:boolean;known?:Timber}
/** A tree that is ready. */
export interface Grown {id:number;form:number;tree?:Timber;picture:Portrait}
/** The pictures of the leaves of trees or of shrubs, for the orders with their names. */
export interface Leafy {sheets:Sheets;of:'leaves'|'shrubs'}
self.onmessage=({data:order}:MessageEvent<Order|Leafy['of']>)=>{
  if(order==='leaves'||order==='shrubs'){
    const sheets=order==='leaves'?drawSheets():drawShrubs()
    self.postMessage({sheets,of:order} satisfies Leafy,{transfer:[sheets.leaves.buffer,sheets.shoots.buffer]})
    return
  }
  const {id,form,season,deep,known}=order,tree=known??growTree(id,form,deep),picture=paintTree(tree,id,season),given=[picture.light.buffer,picture.body.buffer]
  if(known)self.postMessage({id,form,picture} satisfies Grown,{transfer:given})
  else self.postMessage({id,form,tree,picture} satisfies Grown,{transfer:[...given,tree.position.buffer,tree.normal.buffer,tree.grain.buffer,tree.shade.buffer,...tree.rings.map(({index})=>index.buffer)]})
}
