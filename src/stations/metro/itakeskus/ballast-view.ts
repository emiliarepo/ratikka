import type {Tile} from '../../../town/ground/spatial.js'
import {subtractShellVolumes} from '../../parts/access/shell-opening.js'
import type {Point} from '../../parts/platforms/frame.js'
import {itisAReviewed} from './a-approach-study.js'
import {itisDeckAt,itisLocal,itisWorld,platformY,shoulderY,tallinnanaukioCover,type XY} from './layout.js'

// Only the already-modelled ballast underneath the covered station. Stop
// short of the concrete ends and retaining edges. The filled rail shoulder
// below keeps a physical visual bottom, even when inaccurate terrain is cut.
// Keep the slab and platform decks strictly outside this vertical volume.
export const itisCentralBallast=Object.freeze({
  x0:-45.70,x1:87.96,z0:7.08,z1:16.46,y0:4.647,y1:5.60,
})
const west={x0:-105,x1:itisCentralBallast.x0,y0:4.86,y1:itisCentralBallast.y1,z0:-5.68,z1:18.28}
const beds=[{...itisCentralBallast,x1:tallinnanaukioCover.end,z1:16.9},
  {...itisCentralBallast,x1:tallinnanaukioCover.end,z0:-6.51,z1:.65},
  {...itisCentralBallast,x0:tallinnanaukioCover.start,x1:tallinnanaukioCover.end,z0:.64,z1:20.58},
  west,{...west,x0:-90,x1:-69,z0:18.27,z1:18.55}]
const base=itisWorld([0,0,0]),xAxis=itisWorld([1,0,0]),zAxis=itisWorld([0,0,1])
const boundary=beds.flatMap(b=>[b.x0,b.x1].flatMap(x=>[b.z0,b.z1].map(z=>itisWorld([x,0,z]))))
const minX=Math.min(...boundary.map(p=>p[0])),maxX=Math.max(...boundary.map(p=>p[0]))
const minZ=Math.min(...boundary.map(p=>p[2])),maxZ=Math.max(...boundary.map(p=>p[2]))
export const itisBallastSourceTiles=Object.freeze({
  '37_-24':'1d7966ecd415966d31976c435c03f57c65949295e924df5477acac73db3ed53b',
  '38_-24':'795029c8a0aad2eb4c93937065e60a539941fbbadae35c0119cae3faa606e80b',
})
export function fitItisWestCover(tile:Tile,pack:string):Tile{
  if(tile.key!=='37_-24'||pack!==itisAReviewed.metro)return tile
  const shell=tile.buildings.find(o=>o.id==='bw1336426505')
  if(!shell||shell.renderTri||!(shell.tri instanceof Int16Array)||shell.tri.length!==90||
     shell.base!==5.23||shell.top!==9.03)return tile
  const vertices:XY[]=[[-98,12.55],[-94,12.55],[-94,17.99],[-98,17.99]].map(([x,z])=>{
    const [u,,v]=itisWorld([x,0,z])
    return [u,v]
  })
  const lining=subtractShellVolumes(shell,[],tile.x+96,tile.z+96,[{vertices,y:[4.8,9.2]}])
  return {...tile,buildings:tile.buildings.map(b=>b===shell?lining:b)}
}
export function itisBallastHidesTerrain(at:Point){
  const [x,y,z]=itisLocal(at)
  return beds.some(b=>x>b.x0&&x<b.x1&&z>b.z0&&z<b.z1&&y>b.y0&&y<b.y1)
}
/** The hall between its outer walls, on to where the square ends over the tracks. */
export function itisRoofs(x:number,z:number){
  const [u,,v]=itisLocal([x,0,z])
  return u>itisCentralBallast.x0&&u<tallinnanaukioCover.end&&v>-6.93&&v<21.4
}
export function itisBallastTerrainFragment(x:number,z:number,size:number){
  // No change to geometry, material tessellation, collision, deck height,
  // shadow-caster objects or any other cell. This is a near clip only.
  if(size!==192||!Number.isInteger(x/size)||!Number.isInteger(z/size)||
     !Object.hasOwn(itisBallastSourceTiles,x/size+'_'+z/size)||
     x>maxX||x+size<minX||z>maxZ||z+size<minZ)return ''
  const f=(n:number)=>n.toFixed(9)
  const cut=beds.map(b=>`(itisBallastX>${f(b.x0)}&&itisBallastX<${f(b.x1)}
    &&itisBallastZ>${f(b.z0)}&&itisBallastZ<${f(b.z1)}&&worldPos.y>${f(b.y0)}&&worldPos.y<${f(b.y1)})`).join('||')
  return `{vec2 itisBallastDelta=worldPos.xz-vec2(${f(base[0])},${f(base[2])});
    float itisBallastX=dot(itisBallastDelta,vec2(${f(xAxis[0]-base[0])},${f(xAxis[2]-base[2])}));
    float itisBallastZ=dot(itisBallastDelta,vec2(${f(zAxis[0]-base[0])},${f(zAxis[2]-base[2])}));
    if(${cut}) discard;}`
}
const westOverhang=new Set([983548352,1895504924,839276119,948909449])
export function itisBallastRenderPlants(tile:Pick<Tile,'key'|'plants'>){
  if(tile.key==='37_-24')return tile.plants.filter(([x,y,z,,kind,seed])=>{
    if(y<=west.y0||y>=west.y1||!['linden','street linden','bush','grass'].includes(kind))return true
    const [u,,v]=itisLocal([x,y,z])
    if(u<=west.x0||u>=west.x1)return true
    return !itisBallastHidesTerrain([x,y,z])&&!(v>=west.z1&&v<19.1&&westOverhang.has(seed))
  })
  if(tile.key!=='38_-24')return tile.plants
  return tile.plants.filter(([x,y,z])=>y<=shoulderY||y>=platformY||
    itisDeckAt([x,platformY,z])===undefined&&!itisBallastHidesTerrain([x,y,z]))
}
