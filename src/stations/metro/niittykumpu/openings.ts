import type {Tile} from '../../../town/ground/spatial.js'
import type {Polygon} from '../../../town/buildings/walls.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
import {angle,portals,world,type Plan} from './access.js'

const mall={owner:'bw408574589',tile:'-53_-1',sourceFaces:58,
  sourceSha256:'0413ab2cf978d6394d5db9f9a14537f8cc2a73855cb4d988a39da5af65d1805a'}
const left=18.85,right=23.15
const [x0,,z0]=world([0,0],0),c=Math.cos(angle),s=Math.sin(angle)
function point(u:number,v:number):Plan{
  const [x,,z]=world([u,v],0)
  return [x,z]
}

// Split the repeated outline at the two skew facades. The side branch
// stops at the upper bank and lift doors, where passage control takes over.
function splitMall(poly:Polygon):Polygon[]{
  const [ring]=poly
  if(poly.length!==1||ring.length!==20)throw Error('Unexpected Niitty outline')
  function jamb(i:number,u:number):Plan{
    const a=ring[i],b=ring[i+1]
    const along=([x,z]:Plan)=>c*(x-x0)+s*(z-z0)
    const t=(u-along(a))/(along(b)-along(a))
    if(!(t>0&&t<1))throw Error('Niitty jamb outside facade')
    return [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]
  }
  return [
    [[...ring.slice(0,7),jamb(6,left),point(left,-8),point(17.6,-8),
      point(17.6,-4.4),point(15.54,-4.4),point(15.54,1.2),point(9.55,1.2),
      point(9.55,6.35),point(17.6,6.35),point(17.6,40),point(left,40),
      jamb(15,left),...ring.slice(16)]],
    [[jamb(6,right),...ring.slice(7,16),jamb(15,right),point(right,40),
      point(24.4,40),point(24.4,-8),point(right,-8)]],
  ]
}

// Corners of the wall at each door, from the packed outline above.
export const mallFronts={
  north:[[-10176.16,-110.63],[-10128.90,-113.64]],
  A:[[-10128.90,-113.64],[-10119.18,-110.97]],
  prow:[[-10119.18,-110.97],[-10111.12,-115.25]],
  C:[[-10136.11,-58.56],[-10196.52,-76.09]],
  park:[[-10127.10,-40.41],[-10136.11,-58.56]],
} as const

export async function fitNiittykumpuTile(tile:Tile):Promise<Tile>{
  if(!tile.walls?.some(([id])=>id===mall.owner)){
    if(tile.key===mall.tile)throw Error('Missing Niitty collision outline')
    return tile
  }
  const fitted=await cutStreetShell(tile,{...mall,prisms:portals.map(({end:v,y})=>({
    vertices:[point(left,v-.2),point(right,v-.2),point(right,v+.2),point(left,v+.2)],
    y:[y-.18,y+2.55] as const,
  }))})
  // Pale folded sheet covers the mall above its street windows. The
  // renderer's parking garage finish draws it without window bays.
  const buildings=fitted.buildings.map(b=>b.id===mall.owner?
    {...b,kind:'garage',facade:'metal',floors:2,colour:[0xf0f1ec,1,0x6b7168,1]}:b)
  return {...fitted,buildings,walls:tile.walls.flatMap(([id,poly]):[string,Polygon][]=>
    id===mall.owner?splitMall(poly).map(p=>[id,p]):[[id,poly]])}
}

// Trim the pavement under the mall, upper escalator, cars and metal sills.
// Retain the packed height field for walking out onto the street.
export const niittykumpuTerrainRects=[
  [17.6,24.4,-11.56,43.38],
  [left,right,-11.78,-11.56],
  [left,right,43.38,43.6],
  [0,17.6,-4.4,1.2],
  [7.1,17.6,1.2,6.35],
] as const

export function niittykumpuTerrainCut(x?:number,z?:number,size=0){
  // Tile borders hang 5 m skirts through the hall and the B passage below them.
  const skirts=x===undefined||z===undefined||x<= -10120&&x+size>= -10240&&z<= -58&&z+size>= -165
  if(!skirts)return ''
  const cuts=niittykumpuTerrainRects.map(rect=>{
    const [a,b,d,e]=rect.map(n=>n.toFixed(2))
    return `(u>=${a}&&u<=${b}&&v>=${d}&&v<=${e})`
  })
  return `{vec2 p=worldPos.xz-vec2(${x0},${z0});
    float u=dot(p,vec2(${c},${s})),v=dot(p,vec2(${-s},${c}));
    if(worldPos.y>3.5&&worldPos.y<5.0&&(${cuts.join('||')}))discard;
    if(worldPos.y<1.4&&((u> -21.0&&u<17.6&&v> -4.5&&v<31.0)||(u> -85.0&&u< -12.0&&v> -30.0&&v<27.0)))discard;}`
}

// Sea level intersects the transfer hall and the two flights meeting it.
export function niittykumpuWaterCut(){
  return `{vec2 p=vSurface.xz-vec2(${x0},${z0});
    float u=dot(p,vec2(${c},${s})),v=dot(p,vec2(${-s},${c}));
    if((u> -21.0&&u<21.0&&v> -4.5&&v<31.0)||(u> -85.0&&u< -12.0&&v> -30.0&&v<27.0))discard;}`
}
