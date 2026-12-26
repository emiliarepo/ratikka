import * as T from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {float,floor,int,ivec2,positionWorld,texture} from 'three/tsl'
import {flag,pair} from './gpu/nodes.js'
import {openings,type Keep} from './gpu/openings.js'
import {SIZE,type Tile} from '../town/ground/spatial.js'

type Ground=Pick<Tile,'i'|'k'|'h'>
/** Metres per cell. Tiles divide evenly, and a height sample lies on every cell corner. */
const CELL=3
const PER=SIZE/CELL
/** Tiles along one side of the map. They reach at least 576 m from the eye. */
const SPAN=8
const WIDTH=PER*SPAN

/** Mark the cells whose ground lies wholly above a height in centimetres. */
export function dryCells(h:ArrayLike<number>,level:number,out:Uint8Array,offset=0,stride=PER){
  for(let row=0;row<PER;row++)for(let col=0;col<PER;col++){
    let dry=255
    for(let b=0;b<=CELL&&dry;b++)for(let a=0;a<=CELL;a++)
      if(h[(row*CELL+b)*(SIZE+1)+col*CELL+a]<=level){dry=0;break}
    out[offset+row*stride+col]=dry
  }
}

/**
 * Where solid ground covers the sea. The sea is one endless plane, so without
 * this it also fills every tunnel and hall that dips below its surface. From
 * above, the sea stays whole, so it still shows through openings in the ground.
 */
export function createLand(level:number){
  const data=new Uint8Array(WIDTH*WIDTH),map=new T.DataTexture(data,WIDTH,WIDTH,T.RedFormat)
  map.unpackAlignment=1
  // Island cover at several radii, from the same cells as the exact
  // underground test. The atlas wraps at the world origin.
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  const slots=Array.from({length:SPAN*SPAN},():Ground|undefined=>undefined)
  const uniforms={land:texture(map),landFrom:pair(NaN,NaN),underground:flag()}
  // Drop the parts of the sea that lie inside the ground, for an eye that is down there itself.
  const cell=floor(positionWorld.xz.div(CELL)),at=cell.sub(uniforms.landFrom),wrap=(v:Node<'float'>)=>int(v).bitAnd(int(WIDTH-1))
  const known=at.x.greaterThanEqual(0).and(at.y.greaterThanEqual(0)).and(at.x.lessThan(WIDTH)).and(at.y.lessThan(WIDTH))
  const solid=(uniforms.land.load(ivec2(wrap(cell.x),wrap(cell.y))) as unknown as Node<'vec4'>).r.greaterThan(.5)
  const above:Keep=uniforms.underground.and(known).and(solid).not()
  let ci=NaN,ck=NaN,seen=NaN
  return {
    uniforms,
    coast(radius:number){
      const uv=positionWorld.xz.div(CELL*WIDTH)
      const area=(uniforms.land.sample(uv) as unknown as TextureNode).level(float(Math.log2(radius/CELL))) as unknown as Node<'vec4'>
      return known.select(area.r,0)
    },
    /** True where the sea stays, with the openings that stations ask for in `cuts`. */
    sea(cuts:string):Keep{
      const mask=openings()(cuts)
      return mask?mask.and(above):above
    },
    /** Call each frame. The map only changes when the eye or the city has moved on by a tile. */
    update(eye:{x:number;z:number},active:ReadonlyMap<string,{tile:Ground}>,version:number,underground:boolean){
      uniforms.underground.value=underground
      const i0=Math.floor(eye.x/SIZE)-SPAN/2,k0=Math.floor(eye.z/SIZE)-SPAN/2
      if(i0===ci&&k0===ck&&version===seen)return
      ci=i0;ck=k0;seen=version
      uniforms.landFrom.value.set(i0*PER,k0*PER)
      let changed=false
      for(let i=i0;i<i0+SPAN;i++)for(let k=k0;k<k0+SPAN;k++){
        // Each tile keeps its place in the texture while the eye moves.
        const col=i&SPAN-1,row=k&SPAN-1,n=row*SPAN+col,tile=active.get(i+'_'+k)?.tile
        if(slots[n]===tile)continue
        slots[n]=tile
        changed=true
        const offset=row*PER*WIDTH+col*PER
        if(tile)dryCells(tile.h,level*100,data,offset,WIDTH)
        else for(let r=0;r<PER;r++)data.fill(0,offset+r*WIDTH,offset+r*WIDTH+PER)
      }
      if(changed)map.needsUpdate=true
    },
    dispose(){map.dispose()}
  }
}
