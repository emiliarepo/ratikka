import type {Shoot} from '../flora/index.js'
import type {Tile} from '../ground/spatial.js'
import {localSurface} from '../ground/spatial.js'
import {seedOf} from './sizes.js'

/** Marks the pictures of a planted hedge, which stay down where it has grown leaf by leaf. */
export const HEDGE='hedge'
/** The hedges that the rules have planted, as shrubs of a picture each. They are seen far away, in winter, and where the graphics grow no leaves. */
export function hedgerow(tile:Tile):Shoot[]{
  return tile.props.flatMap(([kind,x,,z,yaw,,id])=>kind!=='hedge'?[]:[-.38,.38].map((u):Shoot=>{
    const X=x+Math.cos(yaw)*u,Z=z+Math.sin(yaw)*u,seed=seedOf(id)^Math.round(X*7)*7919^Math.round(Z*7)
    return [X,localSurface(tile,X,Z).y-.05,Z,1.12,'bush',seed>>>0,HEDGE]
  }))
}
