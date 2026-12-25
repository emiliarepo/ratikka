import type {Tile} from '../../../town/ground/spatial.js'
import {renderTriangles} from '../../../town/ground/spatial.js'
import {fitItisWestCover} from '../itakeskus/ballast-view.js'
import {dStudyCut,fitItisMallPlatform} from '../itakeskus/d-study-cut.js'
import {siiliTerrainTile} from '../siilitie/surface.js'
import {eastAccess} from './contract.js'
import {openBed} from '../itakeskus/open-bed.js'
import {correctItisTrench} from '../itakeskus/trench-receipt.js'

export const eastShells=['b743328','bw15802301','bw52084398','b755883','bw1362626478','bw1362626479'] as const
const overlaps=new Set(['28_-21','28_-22'])
export function fitEastTile(tile:Tile,data:object|undefined):Tile{
  const access=eastAccess(data)
  if(!access)return tile
  if(overlaps.has(tile.key))return siiliTerrainTile(tile)
  if(tile.key===dStudyCut.tile)return fitItisMallPlatform(cutExactItisShell(tile))
  return openBed(fitItisWestCover(correctItisTrench(tile,access.westTrench),access.pack),access.directions)
}

/** Caller must have checked the exact pinned tile and source triangle SHA. */
export function cutExactItisShell(tile:Tile):Tile{
  if(tile.key!==dStudyCut.tile)throw Error('Wrong exact Itis aperture tile')
  const shell=tile.buildings.find(b=>b.id===dStudyCut.owner)
  if(!shell||shell.renderTri||shell.renderSource||!(shell.tri instanceof Int32Array)||
     shell.tri.length!==dStudyCut.faceCount*9)
    throw Error('Wrong exact Itis aperture shell')
  const cut={...shell,...renderTriangles(shell.tri,dStudyCut.rows,tile.x+96,tile.z+96)}
  return {...tile,buildings:tile.buildings.map(b=>b===shell?cut:b)}
}
