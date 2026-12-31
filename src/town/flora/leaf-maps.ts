import {DataArrayTexture,LinearFilter,LinearMipmapLinearFilter,RGBAFormat} from 'three'
import {HEAD,HEAD_LEAF,LEAF_SIDE,SHOOT_SIDE,SORTS,VARIANTS,type Sheets} from './foliage.js'

// The pictures of leaves and shoots on the graphics card, one layer for each. They are empty until a worker has drawn them.

function empty(side:number,layers:number){
  const map=new DataArrayTexture(new Uint8Array(side*side*4*layers),side,side,layers)
  map.format=RGBAFormat
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.anisotropy=4
  map.needsUpdate=true
  return map
}
export const leafMap=empty(LEAF_SIDE,SORTS.length),shootMap=empty(SHOOT_SIDE,SORTS.length*VARIANTS)
let shrubs:{leaves:DataArrayTexture;shoots:DataArrayTexture}|undefined
/** The same for the shrubs. Only Ultra grows those leaf by leaf, so nothing else has these. */
export const shrubMaps=()=>shrubs??={leaves:empty(LEAF_SIDE,HEAD_LEAF+1),shoots:empty(SHOOT_SIDE,HEAD+1)}
/** Hang the pictures that `drawSheets` and `drawShrubs` made. */
export function hangSheets({leaves,shoots}:Sheets,on:{leaves:DataArrayTexture;shoots:DataArrayTexture}={leaves:leafMap,shoots:shootMap}){
  for(const [map,data] of [[on.leaves,leaves],[on.shoots,shoots]] as const){
    map.image.data=data
    map.needsUpdate=true
  }
}
