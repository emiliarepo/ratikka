import {localSurface,surfaceId,type Tile} from '../ground/spatial.js'
import {lot} from './thicket.js'

// The young trees of a wood. The map has only the grown ones, and a wood of those is a row of balls on sticks. In a real one rowans and birches come up
// wherever some light falls in, most of all along the edge, and close it down to the ground.

/** Ground of woods, and ground that a young tree may lean over. */
const WOOD=2,SOFT=new Set([0,1,2,3,4,14,15])
/** Metres between two places where one may stand, how far from the edge of a wood it is light, and how far a trunk keeps others away. */
const SPACE=2.7,LIGHT=6.5,TRUNK=1.1
/** The share of the places that are taken along the edge and further in. */
const EDGE=.7,DEEP=.06
const AROUND=Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)] as const)
/** The share of its height by which one stands in the ground. */
const SUNK=.3
export type Sapling=[x:number,y:number,z:number,tall:number,kind:string,seed:number]

/** The young trees among the grown ones of a tile. */
export function undergrowth(tile:Parameters<typeof localSurface>[0],tall:readonly (readonly [x:number,y:number,z:number,tall:number,...rest:unknown[]])[]):Sapling[]{
  const cells=new Map<string,(typeof tall)[number][]>(),key=(x:number,z:number)=>Math.floor(x/9)+','+Math.floor(z/9)
  for(const tree of tall)if(tree[3]>6&&surfaceId(tile,tree[0],tree[2])===WOOD){
    const at=key(tree[0],tree[2]),list=cells.get(at)
    if(list)list.push(tree)
    else cells.set(at,[tree])
  }
  const out:Sapling[]=[]
  if(!cells.size)return out
  for(let i=Math.ceil(tile.x/SPACE);i*SPACE<tile.x+192;i++)for(let k=Math.ceil(tile.z/SPACE);k*SPACE<tile.z+192;k++){
    const x=(i+(lot(i,k,41)-.5)*.9)*SPACE,z=(k+(lot(i,k,42)-.5)*.9)*SPACE,inside=(a:number,b:number)=>a>=tile.x&&b>=tile.z&&a<tile.x+192&&b<tile.z+192
    if(!inside(x,z)||surfaceId(tile,x,z)!==WOOD)continue
    const near:(typeof tall)[number][]=[]
    for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(const tree of cells.get(key(x+a*9,z+b*9))??[])if(Math.hypot(tree[0]-x,tree[2]-z)<9)near.push(tree)
    // Two trees are no wood.
    if(near.length<3||near.some(tree=>Math.hypot(tree[0]-x,tree[2]-z)<TRUNK))continue
    const light=AROUND.some(([a,b])=>inside(x+a*LIGHT,z+b*LIGHT)&&surfaceId(tile,x+a*LIGHT,z+b*LIGHT)!==WOOD)
    if(lot(i,k,43)>(light?EDGE:DEEP))continue
    // None hangs over a path, a street or a track.
    if(AROUND.some(([a,b])=>[1.7,3.2].some(far=>inside(x+a*far,z+b*far)&&!SOFT.has(surfaceId(tile,x+a*far,z+b*far)))))continue
    const high=3+4.2*lot(i,k,44)**1.7
    // Its lowest boughs lie on the ground, and no trunk shows below them.
    out.push([x,localSurface(tile,x,z).y-high*SUNK,z,high*(1+SUNK),lot(i,k,46)<.72?'rowan':'birch',Math.floor(lot(i,k,45)*2**31)])
  }
  return out
}
