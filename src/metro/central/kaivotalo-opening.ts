import type {Tile} from '../../core/spatial.js'
import {cutStreetShell} from '../access/shell-opening.js'
import {kaivotaloArcadeBounds,kaivotaloArcadeBuilding,kaivotaloArcadeVertical} from './kaivotalo-arcade.js'

// Across the actual recessed pedestrian arcade, not the overlying office
// block or the parallel street entrance. Captured on private tile -2_-1.
export const kaivotaloOpening={
  owner:kaivotaloArcadeBuilding,tile:'-2_-1',sourceFaces:236,
  sourceSha256:'d2c13d4e27148a548e6a3321fb86838bf8b6e321024fdc77fd616e617e1ace4c',
  boxes:kaivotaloArcadeBounds.map(([a,b,c,d])=>[
    [a,kaivotaloArcadeVertical[0],c],[b,kaivotaloArcadeVertical[1],d],
  ] as const),
} as const
export const cutKaivotaloArcade=(tile:Tile)=>cutStreetShell(tile,kaivotaloOpening)
