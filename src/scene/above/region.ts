import * as T from 'three'
import {CompactWays,trace} from '../../ui/map/compact.js'
import {LIT} from '../../town/far/houses.js'

/** Metres between two points of a shore, a wood and a street that are kept. */
export const GAPS={sea:5,water:6,green:14,main:5} as const
/** Half the width of a large street, and how far the light of a lamp reaches on the ground. */
const STREET=13,POOL=21

/** What lies on the ground of the whole region, as a picture: water, greenery, large streets and the light of lamps. */
export function* paintRegion(ways:CompactWays,bounds:readonly number[],lamps:Iterable<readonly [x:number,z:number,power:number]>,texel:number):Generator<void,T.DataTexture>{
  const [left,top,right,bottom]=bounds,wide=Math.round((right-left)/texel),high=Math.round((bottom-top)/texel)
  const canvas=new OffscreenCanvas(wide,high),ink=canvas.getContext('2d',{willReadFrequently:true})
  if(!ink)throw Error('No picture of the region')
  ink.fillStyle='#000'
  ink.fillRect(0,0,wide,high)
  ink.setTransform(1/texel,0,0,1/texel,-left/texel,-top/texel)
  ink.globalCompositeOperation='lighter'
  ink.lineJoin='round'
  let done=0
  const sea=new Path2D()
  for(const {kind,points,ends} of ways.batches){
    for(let i=0;i<ends.length;i++){
      const from=i?ends[i-1]:0
      if(kind==='sea'){trace(sea,points,from,ends[i],0);sea.closePath();continue}
      const path=new Path2D()
      trace(path,points,from,ends[i],0)
      if(kind==='main'){ink.strokeStyle='#00f';ink.lineWidth=STREET;ink.stroke(path)}
      else{ink.fillStyle=kind==='green'?'#0f0':'#f00';ink.fill(path)}
      if(++done%400===0)yield
    }
  }
  ink.fillStyle='#f00'
  ink.fill(sea,'evenodd')
  yield
  const light=new Float32Array(wide*high),reach=Math.ceil(POOL/texel)+1
  done=0
  for(const [x,z,power] of lamps){
    const u=(x-left)/texel-.5,v=(z-top)/texel-.5,a=Math.round(u),b=Math.round(v)
    for(let j=Math.max(0,b-reach);j<=Math.min(high-1,b+reach);j++)for(let i=Math.max(0,a-reach);i<=Math.min(wide-1,a+reach);i++){
      const far=Math.hypot(i-u,j-v)*texel/POOL
      if(far<1)light[j*wide+i]+=power*(1-far*far)**2
    }
    if(++done%4000===0)yield
  }
  const data=new Uint8Array(4*wide*high),rows=256
  for(let y=0;y<high;y+=rows){
    const n=Math.min(rows,high-y),part=ink.getImageData(0,y,wide,n).data
    for(let i=0,o=4*wide*y,l=wide*y;i<part.length;i+=4,o+=4,l++){
      data[o]=part[i];data[o+1]=part[i+1];data[o+2]=part[i+2]
      data[o+3]=Math.min(255,Math.round(LIT*Math.sqrt(light[l])))
    }
    yield
  }
  const map=new T.DataTexture(data,wide,high)
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.generateMipmaps=true
  map.anisotropy=8
  map.needsUpdate=true
  return map
}
