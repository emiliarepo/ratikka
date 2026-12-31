import {DataArrayTexture,LinearFilter,LinearMipmapLinearFilter,RGBAFormat} from 'three'
import {LEAF_SIDE,SHOOT_SIDE,SORTS,VARIANTS,type Sheets} from './foliage.js'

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
/** Hang the pictures that `drawSheets` made. */
export function hangSheets({leaves,shoots}:Sheets){
  for(const [map,data] of [[leafMap,leaves],[shootMap,shoots]] as const){
    map.image.data=data
    map.needsUpdate=true
  }
}
