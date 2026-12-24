import {finite,list,numbers,record} from '../../core/rc.js'
import type {Lamp} from './lamps.js'

/** How a lamp of a kind shines, from its foot or from the end of its wire. */
export type Shine=(mount:string,size:number,x:number,y:number,z:number,yaw:number)=>Lamp|undefined
/** The street lamps of one tile, by its key. */
export type LampPlaces=(key:string)=>readonly Lamp[]|undefined

/** Read `lamps.rc`, which `compiler/lamp_places.py` writes: every street lamp of the whole city. The lamps of a
 * tile are only made when somebody asks for them. */
export function lampPlaces(raw:unknown,shine:Shine):LampPlaces {
  if(!record(raw)||raw.version!==1||!finite(raw.tile)||!finite(raw.step)||!finite(raw.turns)||!list(raw.kinds)||!record(raw.tiles))throw Error('Bad RC lamp places')
  const {tile,step,turns,tiles}=raw,kinds=raw.kinds.map(kind=>{
    if(!list(kind)||typeof kind[0]!=='string'||!finite(kind[1]))throw Error('Bad RC lamp kind')
    return [kind[0],kind[1]] as const
  })
  const made=new Map<string,readonly Lamp[]>()
  return key=>{
    const known=made.get(key)
    if(known)return known
    const flat=tiles[key]??[],lamps:Lamp[]=[],[i,k]=key.split('_').map(Number)
    if(!numbers(flat)||flat.length%5)throw Error('Bad RC lamps of '+key)
    let x=0,y=0
    for(let n=0;n<flat.length;n+=5){
      x+=flat[n+1]
      y+=flat[n+2]
      const [mount,size]=kinds[flat[n]],lamp=shine(mount,size,i*tile+x*step,y*step,k*tile+flat[n+3]*step,flat[n+4]/turns*Math.PI*2)
      if(lamp)lamps.push(lamp)
    }
    // A ride through the whole region need not hold them all.
    if(made.size>1500)made.clear()
    made.set(key,lamps)
    return lamps
  }
}
