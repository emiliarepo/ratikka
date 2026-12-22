import {ShapeUtils,Vector2} from 'three'
import {footprint} from '../../parts/access/footprint.js'
import {eastCars,eastDoors,eastFloors,eastWorld,underpass} from './east.js'
import type {Tile} from '../../../town/ground/spatial.js'
import type {Polygon} from '../../../town/buildings/walls.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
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
    if(worldPos.y>7.5&&worldPos.y<9.5&&(${cuts.join('||')}))discard;
    // The tile border at z=1152 hangs its skirt through the upper hall.
    if(worldPos.y<4.5&&u>=80.4&&u<=105.1&&v>=15.4&&v<=20.2)discard;}`
}

const mall={owner:'bw8034765',tile:'-61_4',sourceFaces:271,
  sourceSha256:'7f800d8323e5976c88c801fbe1d59d3982f9a22bf3bdc124647cf3d3a47c84c5'}

export async function fitMatinkylaTile(tile:Tile){
  const west=await fitMatinkylaWestTile(tile)
  if(!['-60_5','-61_5','-60_4','-61_4'].includes(tile.key))return west
  const fitted=await cutStreetShell(west,{...mall,prisms:[...eastDoors.map(({at,half,entrance:{y}})=>({
    vertices:[at(-half,-.3),at(half,-.3),at(half,.3),at(-half,.3)],y:[y-.1,y+2.65] as const,
  })),{vertices:rect(47.85,50.4,-15,-14),y:[8.43,12.18]}]})
  // Continuous grey sheet stands in for the generic office windows.
  const buildings=fitted.buildings.map(b=>b.id===mall.owner?
    {...b,kind:'garage',facade:'metal',floors:4,colour:[0xc9cdcc,1,0x5c6468,1]}:b)
  const walls=fitted.walls
  if(!walls?.some(([id])=>id===mall.owner))throw Error('Missing Iso Omena footprint')
  return {...fitted,buildings,walls:walls.map(([id,poly]):[string,Polygon]=>{
    if(id!==mall.owner)return [id,poly]
    const [rim,...holes]=poly
    const ring=rim.slice()
    for(const {a,b,index,at,half,entrance} of eastDoors.toSorted((a,b)=>b.index-a.index)){
      if(a.some((v,i)=>v!==rim[index]?.[i])||b.some((v,i)=>v!==rim[index+1]?.[i]))
        throw Error('Iso Omena facade changed')
      if(entrance.label!=='A')ring.splice(index+1,0,at(-half),at(-half,-.85),at(half,-.85),at(half))
    }
    return [id,[ring,...holes]]
  })}
}

const upper=eastFloors.slice(2).map(({plan})=>{
  const vertices=plan.map(([u,v])=>eastWorld([u,0,v]))
  return ShapeUtils.triangulateShape(plan.map(p=>new Vector2(...p)),[])
    .map(face=>face.map(i=>[vertices[i][0],vertices[i][2]] as XZ))
})
const eastCut=footprint([...upper[0],...eastCars.slice(0,2).map(({u,v})=>rect(u-1.15,u+1.15,v-1.15,v+1.15)),
  ...underpass.slice(1).map((b,i)=>{
    const a=underpass[i]
    return ([[a,-1],[a,1],[b,1],[b,-1]] as const).map(([p,k]):XZ=>{
      const [x,,z]=eastWorld([p.u+k*p.half,0,p.v])
      return [x,z]
    })
  })],6.65,12.2,.005)
const bridgeCut=footprint([...upper[1],rect(56.35,58.65,-72.45,-70.15),
  rect(51.8,61.9,-68.4,-64.6)],7.5,13.2,.005)

function rect(a:number,b:number,c:number,d:number){
  return [[a,c],[b,c],[b,d],[a,d]].map(([u,v]):XZ=>{
    const [x,,z]=eastWorld([u,0,v])
    return [x,z]
  })
}

export function matinkylaTerrainCut(x?:number,z?:number,size=0){
  return matinkylaWestTerrainCut(x,z,size)+eastCut.terrain(x,z,size)+bridgeCut.terrain(x,z,size)
}
