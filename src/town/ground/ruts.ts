import {DataTexture,LinearFilter,RedFormat} from 'three'
import {texture} from 'three/tsl'
import {pair} from '../../render/gpu/nodes.js'
import {lanes} from '../streets/roads/layout.js'
import {DECK,readStreets} from '../streets/roads/record.js'
import {SIZE,type Tile} from './spatial.js'

// Four samples a metre, centred in whole metres so the wheel paths never slide.
const SIDE=512,SCALE=4,RADIUS=SIDE/SCALE/2
const data=new Uint8Array(SIDE*SIDE)
export const ruts=new DataTexture(data,SIDE,SIDE,RedFormat)
ruts.magFilter=ruts.minFilter=LinearFilter
ruts.needsUpdate=true
export const wheelMarks=texture(ruts),rutCentre=pair(),rutSpan=2*RADIUS

/** Darkest at the tyre, fading into the ridge between the wheels. Overlapping paths share the deeper rut. */
function tyre(x:number,z:number){
  for(let j=Math.max(0,Math.floor(z)-2);j<=Math.min(SIDE-1,z+2);j++)
    for(let i=Math.max(0,Math.floor(x)-2);i<=Math.min(SIDE-1,x+2);i++){
      const depth=1-((i+.5-x)**2+(j+.5-z)**2)/4,k=j*SIDE+i
      if(depth>0)data[k]=Math.max(data[k],255*depth*depth)
    }
}

const loaded=new Map<string,unknown>()
export function wheelTracks(tiles:ReadonlyMap<string,Tile>,{x,z}:{x:number;z:number}){
  const centre=rutCentre.value
  if(Math.abs(x-centre.x)>16||Math.abs(z-centre.y)>16||!loaded.size){
    centre.set(Math.round(x),Math.round(z))
    loaded.clear()
  }else{
    let changed=false
    for(const [key,streets] of loaded)if(tiles.get(key)?.streets!==streets)changed=true
    if(!changed)return
  }
  const west=centre.x-RADIUS,north=centre.y-RADIUS
  data.fill(0)
  for(let i=Math.floor(west/SIZE);i<=Math.floor((west+rutSpan)/SIZE);i++)
    for(let k=Math.floor(north/SIZE);k<=Math.floor((north+rutSpan)/SIZE);k++){
      const key=i+'_'+k,tile=tiles.get(key)
      loaded.set(key,tile?.streets)
      if(!tile)continue
      for(const street of readStreets(tile.streets)){
        if(street.flags&DECK)continue
        for(let s=0;s<street.length;s+=.125){
          const p=street.at(s),a=tile.x+p.x-west,b=tile.z+p.z-north
          if(a< -p.left-p.right||b< -p.left-p.right||a>rutSpan+p.left+p.right||b>rutSpan+p.left+p.right)continue
          const {lines}=lanes(street,p)
          for(let l=1;l<lines.length;l++){
            const mid=(lines[l-1]+lines[l])/2
            for(const d of [mid-.78,mid+.78])tyre((a+p.nx*d)*SCALE,(b+p.nz*d)*SCALE)
          }
        }
      }
    }
  ruts.needsUpdate=true
}
