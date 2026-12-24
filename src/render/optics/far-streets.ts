import type {LampPlaces} from './lamp-places.js'
import type {Lamp} from './lamps.js'

/** The coarse ground of the whole region: its corner, the points to a row, the metres between them, the heights in
 * centimetres and the kinds of ground. */
export interface FarGround {x:number;z:number;dim:number;step:number;h:Int16Array;ground:Uint8Array}

/** Kinds of ground that cars drive on: asphalt, setts and cast concrete. */
const ROADS=new Set([7,22,25])
const TILE=192
/** Lamps are this many points of the grid apart. */
const APART=4

/** Lamps for streets beyond the loaded tiles in a city without `lamps.rc`. These are guesses: one lamp to every 32 m of
 * road on the coarse ground. */
export function farStreets({x:west,z:north,dim,step,h,ground}:FarGround):LampPlaces {
  const tiles=new Map<string,Lamp[]>(),deep=ground.length/dim
  function guess(i:number,k:number){
    const lamps:Lamp[]=[],a0=Math.round((i*TILE-west)/step),b0=Math.round((k*TILE-north)/step),n=TILE/step
    for(let b=b0;b<b0+n;b+=APART)for(let a=a0;a<a0+n;a+=APART){
      // The road point nearest to the middle of the block.
      let best=-1,least=Infinity
      for(let v=0;v<APART;v++)for(let u=0;u<APART;u++){
        const c=a+u,r=b+v,d=(u-1.5)**2+(v-1.5)**2
        if(c<0||r<0||c>=dim||r>=deep||d>=least||!ROADS.has(ground[r*dim+c]))continue
        best=r*dim+c
        least=d
      }
      if(best>=0)lamps.push([west+best%dim*step,h[best]*.01+7.9,north+Math.floor(best/dim)*step,15,123,1,.88,.68])
    }
    return lamps
  }
  return key=>{
    let lamps=tiles.get(key)
    if(!lamps){
      const [i,k]=key.split('_').map(Number)
      tiles.set(key,lamps=guess(i,k))
    }
    return lamps
  }
}
