import type {Mesh,BufferGeometry,MeshPhongMaterial} from 'three'
import {sideRails} from '../../src/town/track/points/index.js'
import {crosswalks} from '../../src/town/streets/crosswalks/index.js'
import type {Tile} from '../../src/town/ground/spatial.js'
import type {Vertex,Ink} from '../../src/render/mesh.js'

declare const tile:Tile
const junctions:Mesh<BufferGeometry,MeshPhongMaterial>|null=sideRails({rails:tile.rails},0)
junctions?.userData.dispose()

// The crossing renderer also accepts the minimal mesh collector used by QA.
const positions:number[]=[], indices:number[]=[]
crosswalks({x:tile.x,z:tile.z,h:tile.h,crosswalks:tile.crosswalks},1,{
  p:positions,i:indices,vertex(p:Vertex,_c:Ink){ positions.push(p[0],p[1],p[2]) }
})
