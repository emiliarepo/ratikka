import type {Tile} from '../../core/spatial.js'
import {renderTriangles} from '../../core/spatial.js'
import {dStudyCut} from '../itakeskus/d-study-cut.js'
import {siiliTerrainTile} from '../siilitie/surface.js'
import {eastAccess} from './contract.js'

export const eastShells=['bw15802301','bw52084398','b755883'] as const
const overlaps=new Set(['28_-21','28_-22'])
export function fitEastTile(tile:Tile,data:object|undefined):Tile{
  if(!eastAccess(data))return tile
  if(overlaps.has(tile.key))return siiliTerrainTile(tile)
  if(tile.key!==dStudyCut.tile)return tile
  const shell=tile.buildings.find(b=>b.id===dStudyCut.owner)
  if(!shell||shell.renderTri||shell.renderSource||shell.tri.length!==890*9)
    throw Error('Wrong exact Itis aperture shell')
  const cut={...shell,...renderTriangles(shell.tri,dStudyCut.rows,tile.x+96,tile.z+96)}
  return {...tile,buildings:tile.buildings.map(b=>b===shell?cut:b)}
}
