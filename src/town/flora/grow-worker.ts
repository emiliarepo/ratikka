import {growTree} from './nursery.js'
import type {Timber} from './timber.js'

/** A tree that is ready. */
export interface Grown {id:number;form:number;tree:Timber}
self.onmessage=({data}:MessageEvent<readonly (readonly [id:number,form:number])[]>)=>{
  for(const [id,form] of data){
    const tree=growTree(id,form)
    self.postMessage({id,form,tree} satisfies Grown,{transfer:[tree.position.buffer,tree.normal.buffer,tree.grain.buffer,...tree.rings.map(({index})=>index.buffer)]})
  }
}
