import type {Tile} from '../../../town/ground/spatial.js'
import {kaivotaloFacade,kaivotaloRun,kaivotaloWorld} from './kaivotalo-access.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
import {kaivotaloArcadeBounds,kaivotaloArcadeBuilding,kaivotaloArcadeVertical} from './kaivotalo-arcade.js'

// Across the actual recessed pedestrian arcade, not the overlying office
// block or the parallel street entrance. Captured on private tile -2_-1.
export const kaivotaloOpening={
  owner:kaivotaloArcadeBuilding,tile:'-2_-1',sourceFaces:236,
  sourceSha256:'d2c13d4e27148a548e6a3321fb86838bf8b6e321024fdc77fd616e617e1ace4c',
    upright:{faces:285,sha256:'f870c63dcbae344a965cc79983d50a4a5e8bd563023a3e02e9a5c1bfe975ae25'},
  boxes:[
    ...kaivotaloArcadeBounds.map(([a,b,c,d])=>[
      [a,kaivotaloArcadeVertical[0],c],[b,kaivotaloArcadeVertical[1],d],
    ] as const),
    [[-316.71,3.35,-34.7],[-314.69,3.52,-28.75]],
  ],
  prisms:[{
    vertices:[[kaivotaloFacade,-3.6],[kaivotaloRun,-3.6],[kaivotaloRun,1.93],[kaivotaloFacade,1.93]].map(([s,d])=>{
      const [x,,z]=kaivotaloWorld([s,0,d])
      return [x,z] as const
    }),
    y:[3.35,4.7],
  }],
} as const
export const cutKaivotaloArcade=(tile:Tile)=>cutStreetShell(tile,kaivotaloOpening)
