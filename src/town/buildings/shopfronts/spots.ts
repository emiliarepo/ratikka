import type {Tile} from '../../ground/spatial.js'
import {shopsOf} from './model.js'

/** Whether a shop has its window on the street within so many metres. `fronts` are the shops of the city, as `fronts.json` lists them. */
export function shopNear(fronts:unknown,tile:Tile,x:number,z:number,reach:number){
  return (tile.buildings??[]).some(b=>{
    let [west,east,north,south]=[Infinity,-Infinity,Infinity,-Infinity]
    for(const [outer] of b.rings)for(const [u,v] of outer??[]){west=Math.min(west,u);east=Math.max(east,u);north=Math.min(north,v);south=Math.max(south,v)}
    if(x<west-reach||x>east+reach||z<north-reach||z>south+reach)return false
    return shopsOf(fronts,tile,b).some(({wall:[ax,az,bx,bz],shops})=>{
      const run=Math.hypot(bx-ax,bz-az)||1
      return shops.some(s=>Math.hypot(ax+(bx-ax)*s.x/run-x,az+(bz-az)*s.x/run-z)<reach)
    })
  })
}
