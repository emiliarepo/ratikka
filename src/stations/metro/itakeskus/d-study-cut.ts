import type {Tile} from '../../../town/ground/spatial.js'
import {subtractShellVolumes} from '../../parts/access/shell-opening.js'
import {itisWorld,ceilingY,shoulderY,type XY} from './layout.js'

export const dPlatformTileSha='809b30c59a950eb7e2f9bf1fab19b2d0f3172ce8d7722c5716c35d8d1ce0703f'

export const dStudyCut={
  owner: 'bw6188896',
  tile: '38_-25',
  faceCount: 445, // source uses Int32; the packed bytes are not Int16 coordinates
  originalTileSha: '613b70f8d912d81ef101a9d94171ee36ac9ac12d5cbd7e688acfe0a7afe1025b',
  originalTriangleSha: 'a00e6f901e9f2f79166f91e3230b5f84bad70111ba86d85a6286607f3c4d1332',
  rows: [
    [148,-627.0,418.0,18709.0,-627.0,1678.0,18709.0,1320.072733,1678.0,17619.186456,-627.0,418.0,18709.0,1320.072733,1678.0,17619.186456,1320.072733,720.392659,17619.186456,1515.553647,1678.0,17509.77208,7486.0,1678.0,14168.0,1515.553647,750.752076,17509.77208,1515.553647,1090.0,17509.77208,1515.553647,750.752076,17509.77208,1320.072733,720.392659,17619.186456,1515.553647,1090.0,17509.77208,1320.072733,720.392659,17619.186456,1320.072733,1090.0,17619.186456,1320.072733,1678.0,17619.186456,1515.553647,1678.0,17509.77208,1515.553647,1343.0,17509.77208,1320.072733,1678.0,17619.186456,1515.553647,1343.0,17509.77208,1320.072733,1343.0,17619.186456],
  ]
} as const

export function fitItisMallPlatform(tile:Tile):Tile{
  const owner=tile.buildings.find(o=>o.id===dStudyCut.owner)
  const doorwayFaces=dStudyCut.faceCount-1+(dStudyCut.rows[0].length-1)/9
  if(tile.key!==dStudyCut.tile||owner?.renderSource?.length!==doorwayFaces||owner.renderTri?.length!==doorwayFaces*9)
    throw Error('Expected the Itis mall with its D street doorway')
  const vertices:XY[]=[[51,14],[131.16,14],[131.16,20.68],[51,20.68]].map(([x,z])=>{
    const [a,,b]=itisWorld([x,0,z])
    return [a,b]
  })
  const mall=subtractShellVolumes(owner,[],tile.x+96,tile.z+96,
    [{vertices,y:[shoulderY,ceilingY]}],[147,148,296,297,298,444])
  return {...tile,buildings:tile.buildings.map(o=>o===owner?mall:o)}
}
