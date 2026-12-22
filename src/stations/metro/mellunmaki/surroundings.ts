import {list,record} from '../../../core/rc.js'
import {SIZE,type GroundMeta} from '../../../town/ground/spatial.js'

// The caller owns the local byte source. Covered cells always use the city reader.
export function mellunmakiSurroundings<T extends GroundMeta>(base:T,manifest:unknown,read:(key:string)=>ArrayBuffer){
  if(!record(manifest)||manifest.version!==1||!list(manifest.cells))throw Error('Invalid branch terrain')
  const existing=new Set(base.cells),extra=new Set<string>()
  const bounds=base.bounds?.slice()
  for(const key of manifest.cells){
    if(typeof key!=='string'||!/^\d{2}_-\d{2}$/.test(key)||extra.has(key))throw Error('Invalid branch cell')
    if(existing.has(key))continue
    const [i,k]=key.split('_').map(Number)
    if(i<35||i>50||k< -43||k> -21)throw Error('Cell outside Mellunmäki corridor')
    extra.add(key)
    if(bounds){
      bounds[0]=Math.min(bounds[0],i*SIZE)
      bounds[1]=Math.min(bounds[1],k*SIZE)
      bounds[2]=Math.max(bounds[2],(i+1)*SIZE)
      bounds[3]=Math.max(bounds[3],(k+1)*SIZE)
    }
  }
  const meta:T={...base,cells:[...base.cells,...extra]}
  if(bounds)meta.bounds=[bounds[0],bounds[1],bounds[2],bounds[3]]
  return {meta,scopedTileBytes:(key:string)=>extra.has(key)?read(key):undefined}
}
