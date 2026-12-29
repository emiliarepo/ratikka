import {SRGBColorSpace,type CompressedTexture,type Texture} from 'three'
import {initialLevel} from '../../render/levels.js'
import {fetchPacked,type Unpacks} from '../../render/materials.js'
import {SHEET,type Season} from './atlas.js'

/** Gives the sheet of a season that `scripts/tree_sheets.py` has packed. */
export type PackedSheets=(season:Season)=>Promise<Texture>
const FORMATS=['astc','etc2','bc']

/** The painted sheet is 21 MB on the graphics card, the largest picture of all, and an iPhone closes a page above 300. Packed it is a
 * quarter of that, and the phone need not paint it. Undefined for computers, and where the card cannot read packed pictures. */
export function packedSheets(display:Unpacks&{api:string}):PackedSheets|undefined{
  if(!initialLevel.compact||display.api!=='WebGPU'||!FORMATS.some(name=>display.hasFeature('texture-compression-'+name)))return
  return async season=>{
    const [map]=await fetchPacked(display,['trees/'+season],30_000) as [CompressedTexture]
    if(map.image.width!==SHEET||map.mipmaps?.length!==Math.log2(SHEET)+1)throw Error('Not the trees of this version')
    // The packer was told that these are plain numbers, or it would have saved on hue.
    map.colorSpace=SRGBColorSpace
    return map
  }
}
