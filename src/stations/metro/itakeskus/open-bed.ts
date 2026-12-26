import type {Tile} from '../../../town/ground/spatial.js'
import type {MetroDirection} from '../../../travel/metro/data.js'

const side=193
// The same bed and bank as scripts/metro_room.py, which must leave the ground of these tiles as it was reviewed.
const BALLAST=.2,BED=.35,HALF=2.4,BANK=.8,DEEP=4.2
const kept=new Set(['35_-23','36_-23','37_-23','37_-24'])
type Way=Pick<MetroDirection,'points'|'corridorSections'>

/** Takes the ground off the open track west of Itäkeskus, up to the edge that the tile before it shares. */
export function openBed(tile:Tile,directions:readonly Way[]|undefined):Tile{
  if(!directions||!kept.has(tile.key))return tile
  const reach=HALF+DEEP/BANK,near=new Float64Array(side**2).fill(reach),level=new Float64Array(side**2).fill(Infinity)
  for(const {points,corridorSections=[]} of directions)for(const {kind,fromS,toS} of corridorSections){
    for(let i=1;i<points.length;i++){
      const [s,ax,ay,az]=points[i-1],[t,bx,by,bz]=points[i]
      const from=Math.max(s,fromS),to=Math.min(t,toS)
      if(from>=to||Math.max(ax,bx)<tile.x-reach||Math.min(ax,bx)>tile.x+192+reach||
         Math.max(az,bz)<tile.z-reach||Math.min(az,bz)>tile.z+192+reach)continue
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx)-reach-tile.x)),x1=Math.min(192,Math.floor(Math.max(ax,bx)+reach-tile.x))
      const z0=Math.max(0,Math.ceil(Math.min(az,bz)-reach-tile.z)),z1=Math.min(192,Math.floor(Math.max(az,bz)+reach-tile.z))
      const dx=bx-ax,dz=bz-az,length=dx*dx+dz*dz
      for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
        const along=length?((tile.x+x-ax)*dx+(tile.z+z-az)*dz)/length:0
        const u=Math.max((from-s)/(t-s),Math.min((to-s)/(t-s),along)),n=z*side+x
        const distance=Math.hypot(tile.x+x-ax-u*dx,tile.z+z-az-u*dz)
        if(distance>=near[n])continue
        near[n]=distance
        // The hill over a tunnel stays.
        level[n]=kind==='covered'?Infinity:ay+u*(by-ay)-BALLAST+Math.max(distance-HALF,0)*BANK
      }
    }
  }
  const h=new Int16Array(tile.h)
  for(let n=0;n<h.length;n++)if(h[n]>level[n]*100&&h[n]<level[n]*100+DEEP*100)h[n]=Math.round((level[n]-BED+BALLAST)*100)
  return {...tile,h,fineTerrain:true}
}
