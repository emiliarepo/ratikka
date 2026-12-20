import type {Tile} from '../../core/spatial.js'
import type {Polygon} from '../../core/walls.js'
import {cutStreetShell} from '../access/shell-opening.js'
import {westMouths,westPlan,westWorld} from './west.js'

const {D,E}=westMouths
const hotel={owner:'br11591517',tile:'-61_5',sourceFaces:84,
  sourceSha256:'e37221cadb1af0c1ec56b0dc3c14ea296b98587b097407b62cfd53875a3638ab'}
const frontage={owner:'bw1206435028',tile:'-61_6',sourceFaces:20,
  sourceSha256:'9c20a6201154f9450542f4cc71537125e9a2de81f25344722497abf722588be5'}
type XZ=[number,number]
function world(u:number,v:number):XZ{
  const [x,,z]=westWorld([u,0,v])
  return [x,z]
}
function prism(u:number,r:number,v:number,t:number,y:number){
  return {vertices:[world(u,v),world(r,v),world(r,t),world(u,t)],y:[y-.25,y+2.65] as const}
}

// Both tiles contain both collision outlines. Intersect each skew edge at
// the jambs so the untouched portions still follow the packed wall.
function openings(id:string,[ring,...holes]:Polygon):Polygon[]{
  function cut(i:number,axis:0|1,value:number):XZ{
    const a=ring[i],b=ring[(i+1)%ring.length]
    const lo=westPlan(...a)[axis],hi=westPlan(...b)[axis]
    const t=(value-lo)/(hi-lo)
    if(!(t>0&&t<1))throw Error('Matinkylä jamb outside wall '+id)
    return [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]
  }
  if(id===hotel.owner){
    const corner=world(E.right,D.left)
    return [[[
      ...ring.slice(0,3),cut(2,0,E.left),world(E.left,15.47),world(105.1,15.47),
      world(105.1,D.left),world(104.63,D.left),world(104.63,D.right),cut(3,1,D.right),...ring.slice(4),
    ],...holes],[[cut(2,0,E.right),ring[3],cut(3,1,D.left),corner]]]
  }
  return [
    [[...ring.slice(0,6),cut(5,1,D.right),cut(9,1,D.right)]],
    [[cut(5,1,D.left),ring[6],cut(6,0,E.right),cut(8,0,E.right),ring[9],cut(9,1,D.left)]],
    [[cut(6,0,E.left),ring[7],ring[8],cut(8,0,E.left)]],
  ]
}

export async function fitMatinkylaWestTile(tile:Tile):Promise<Tile>{
  const source=[hotel,frontage].find(s=>s.tile===tile.key)
  if(!source)return tile
  const fitted=await cutStreetShell(tile,{...source,prisms:[
    prism(D.lip-.2,D.end,D.left,D.right,D.y),prism(E.left,E.right,E.end,E.lip+.2,E.y),
  ]})
  const walls=tile.walls
  if(!walls||![hotel,frontage].every(s=>walls.some(([id])=>id===s.owner)))throw Error('Missing Matinkylä walls')
  return {...fitted,walls:walls.flatMap(([id,poly]):[string,Polygon][]=>
    id===hotel.owner||id===frontage.owner?openings(id,poly).map(p=>[id,p]):[[id,poly]])}
}

// The upper bank roof clears the ground east of u=93. Only the shader
// clips terrain. Ground.move still samples the original heights.
export const westTerrainRects=[
  [93,D.end,D.left,D.right],
  [E.left,E.right,E.end,D.left],
  [105.1,E.left,15.47,D.left],
  [102.8,105.1,15.47,20.15],
] as const

export function matinkylaWestTerrainCut(x?:number,z?:number,size=0){
  if(x!==undefined&&z!==undefined&&(x> -11635||x+size< -11664||z>1165||z+size<1141))return ''
  const [a,,b]=westWorld([0,0,0]),[c,,s]=westWorld([1,0,0])
  const cuts=westTerrainRects.map(rect=>{
    const [left,right,low,high]=rect.map(n=>n.toFixed(2))
    return `(u>=${left}&&u<=${right}&&v>=${low}&&v<=${high})`
  })
  return `{vec2 mw=worldPos.xz-vec2(${a},${b});
    float u=dot(mw,vec2(${c-a},${s-b})),v=dot(mw,vec2(${b-s},${c-a}));
    if(worldPos.y>7.5&&worldPos.y<9.5&&(${cuts.join('||')}))discard;}`
}
