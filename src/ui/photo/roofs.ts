import {SIZE,contains} from '../../town/ground/spatial.js'

import type {Building} from '../../town/ground/spatial.js'
import type {Polygon} from '../../town/buildings/walls.js'
import {finite} from '../../core/rc.js'

export interface RoofTile {
  buildings:readonly (Pick<Building,'rings'>&{top?:unknown})[]
}
export interface Box {
  left:number; right:number; north:number; south:number
  outer:Polygon[number]; holes:Polygon; top:number
}

export function box(outer:Polygon[number],holes:Polygon,top:number):Box{
  let left=Infinity,right=-Infinity,north=Infinity,south=-Infinity
  for(const [x,z] of outer){
    left=Math.min(left,x);right=Math.max(right,x)
    north=Math.min(north,z);south=Math.max(south,z)
  }
  return {left,right,north,south,outer,holes,top}
}
// The owning cell can be next door. Cache bounds only while the tile lives.
const cache=new WeakMap<RoofTile,Box[]>()
export function boxes(tile:RoofTile){
  const cached=cache.get(tile)
  if(cached)return cached
  const list:Box[]=[]
  for(const {rings,top} of tile.buildings)for(const [outer,...holes] of rings){
    if(!finite(top))continue
    list.push(box(outer,holes,top))
  }
  cache.set(tile,list)
  return list
}

export function roof(tiles:ReadonlyMap<string,RoofTile>,x:number,z:number){
  const i=Math.floor(x/SIZE),k=Math.floor(z/SIZE)
  let height=-Infinity
  for(let a=i-1;a<=i+1;a++)for(let b=k-1;b<=k+1;b++){
    const tile=tiles.get(a+'_'+b)
    if(!tile)continue
    for(const r of boxes(tile)){
      if(x<r.left||x>r.right||z<r.north||z>r.south||height>=r.top)continue
      if(contains(x,z,r.outer)&&!r.holes.some(h=>contains(x,z,h)))height=r.top
    }
  }
  return height
}
