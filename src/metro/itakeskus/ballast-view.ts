import type {Tile} from '../../core/spatial.js'
import type {Point} from '../stations/frame.js'
import {itisAReviewed} from './a-approach-study.js'
import {itisLocal,itisWorld,platformY} from './layout.js'

// Only the already-modelled ballast underneath the covered station. Stop
// short of the concrete ends and retaining edges. The filled rail shoulder
// below keeps a physical visual bottom, even when inaccurate terrain is cut.
// Keep the slab and platform decks strictly outside this vertical volume.
export const itisCentralBallast=Object.freeze({
  x0:-45.70,x1:87.96,z0:7.08,z1:16.46,y0:4.647,y1:5.60,
})
const b=itisCentralBallast
const base=itisWorld([0,0,0]),xAxis=itisWorld([1,0,0]),zAxis=itisWorld([0,0,1])
const boundary=[b.x0,b.x1].flatMap(x=>[b.z0,b.z1].map(z=>itisWorld([x,0,z])))
const minX=Math.min(...boundary.map(p=>p[0])),maxX=Math.max(...boundary.map(p=>p[0]))
const minZ=Math.min(...boundary.map(p=>p[2])),maxZ=Math.max(...boundary.map(p=>p[2]))
export const itisBallastSourceTiles=Object.freeze({
  '37_-24':'1d7966ecd415966d31976c435c03f57c65949295e924df5477acac73db3ed53b',
  '38_-24':'795029c8a0aad2eb4c93937065e60a539941fbbadae35c0119cae3faa606e80b',
})
export function itisBallastHidesTerrain(at:Point){
  const [x,y,z]=itisLocal(at)
  return x>b.x0&&x<b.x1&&z>b.z0&&z<b.z1&&y>b.y0&&y<b.y1
}
export function itisBallastTerrainFragment(x:number,z:number,size:number){
  // No change to geometry, material tessellation, collision, deck height,
  // shadow-caster objects or any other cell. This is a near clip only.
  if(size!==192||!Number.isInteger(x/size)||!Number.isInteger(z/size)||
     !Object.hasOwn(itisBallastSourceTiles,x/size+'_'+z/size)||
     x>maxX||x+size<minX||z>maxZ||z+size<minZ)return ''
  const f=(n:number)=>n.toFixed(9)
  return `{vec2 itisBallastDelta=worldPos.xz-vec2(${f(base[0])},${f(base[2])});
    float itisBallastX=dot(itisBallastDelta,vec2(${f(xAxis[0]-base[0])},${f(xAxis[2]-base[2])}));
    float itisBallastZ=dot(itisBallastDelta,vec2(${f(zAxis[0]-base[0])},${f(zAxis[2]-base[2])}));
    if(itisBallastX>${f(b.x0)}&&itisBallastX<${f(b.x1)}&&itisBallastZ>${f(b.z0)}&&itisBallastZ<${f(b.z1)}
       &&worldPos.y>${f(b.y0)}&&worldPos.y<${f(b.y1)}) discard;}`
}
const lowLindens=new Set([
  'n12361283312','n12361283313','n12361283316','n12361283317','n12361283322','n12361283323',
])
const lowBushes=new Set([
  491087415,172119017,460363990,465918790,791749542,519870629,85257209,393512352,
  289332480,710664501,675319599,779543837,1014398526,471889469,354172027,365820076,
  664623739,194355098,681836363,
])
// This exact projected procedural crown rises through the real westbound
// deck, not the center ballast and not a verified outdoor planter. Keep it
// a separate test decision; adjacent row 121 is deliberately not inferred.
function opposingPlatformBush([x,y,z,height,kind,seed,id]:Tile['plants'][number]){
  return !id&&kind==='bush'&&seed===66228909&&x===7308.02&&y===5.35&&z===-4487.06&&height===1.59&&
    y<platformY&&y+height>platformY
}
export function itisBallastRenderPlants(tile:Pick<Tile,'key'|'plants'>,opposingPlant=false){
  if(tile.key!=='38_-24')return tile.plants
  // The exact identified wrongly layered roots only. Keep higher outdoor
  // specimens, other species, generic candidates and the source tile rows.
  return tile.plants.filter(p=>{
    if(opposingPlant&&opposingPlatformBush(p))return false
    const [x,y,z,_height,kind,seed,id]=p
    return !(itisBallastHidesTerrain([x,y,z])&&
      (kind==='linden'&&id&&lowLindens.has(id)||kind==='bush'&&!id&&lowBushes.has(seed)))
  })
}
export function localItisBallastPreview(revision:string|undefined,pack:string|undefined,host:string,query:string){
  const flags=new URLSearchParams(query)
  return revision===itisAReviewed.release&&pack===itisAReviewed.metro&&['127.0.0.1','localhost','[::1]'].includes(host)&&
    flags.has('qa')&&flags.has('itakeskus-station-ballast-proof')
}

export function localItisPlatformPlantPreview(revision:string|undefined,pack:string|undefined,host:string,query:string){
  return localItisBallastPreview(revision,pack,host,query)&&new URLSearchParams(query).has('itakeskus-opposing-platform-plant-proof')
}
