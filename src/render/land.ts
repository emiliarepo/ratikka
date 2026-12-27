import * as T from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {float,floor,int,ivec2,positionWorld,texture,vec4} from 'three/tsl'
import {flag,pair} from './gpu/nodes.js'
import {openings,type Keep} from './gpu/openings.js'
import {SIZE,type Tile} from '../town/ground/spatial.js'

type Ground=Pick<Tile,'i'|'k'|'h'>&Partial<Pick<Tile,'ground'|'factor'|'dim'>>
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

// Keep the exact tunnel mask in red. The other channels count the
// fraction of each cell occupied by sand, exposed rock or low vegetation.
// A paved waterfront contributes to shelter but never to the seabed.
function paintBank(tile:Ground,level:number,data:Uint8Array,offset:number,dry:Uint8Array){
  const {h,ground,dim,factor}=tile
  dryCells(h,level,dry)
  for(let z=0;z<PER;z++)for(let x=0;x<PER;x++){
    const n=(offset+z*WIDTH+x)*4
    data[n]=dry[z*PER+x]
    data[n+1]=data[n+2]=data[n+3]=0
    if(!ground||!dim||!factor)continue
    for(let b=1;b<=2;b++)for(let a=1;a<=2;a++){
      const u=x*CELL+a,v=z*CELL+b,height=h[v*(SIZE+1)+u]
      if(height<=level||height>level+360)continue
      const id=ground[(v*factor+1)*dim+u*factor+1]
      if(id===5)data[n+1]+=63
      else if(id===4)data[n+2]+=63
      else if(id>=1&&id<=3&&height<=level+85)data[n+3]+=63
    }
  }
}

/**
 * Where solid ground covers the sea. The sea is one endless plane, so without
 * this it also fills every tunnel and hall that dips below its surface. From
 * above, the sea stays whole, so it still shows through openings in the ground.
 */
export function createLand(level:number){
  const dry=new Uint8Array(PER*PER),data=new Uint8Array(WIDTH*WIDTH*4),map=new T.DataTexture(data,WIDTH,WIDTH,T.RGBAFormat)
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
      return known.select(area,vec4(0))
    },
    /** True where the sea stays, with the openings that stations ask for in `cuts`. */
    sea(cuts:string):Keep{
      const mask=openings()(cuts)
      return mask?mask.and(above):above
    },
    /** Call each frame. The map only changes when the eye or the city has moved on by a tile. */
    update(eye:{x:number;z:number},active:ReadonlyMap<string,{tile:Ground}>,version:number,underground:boolean,sealed=false){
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
        // Below a closed roof the sea is hidden. Catch up one tile at a time,
        // and finish the whole map at once if the sky comes into view.
        if(sealed&&changed){seen=NaN;map.needsUpdate=true;return}
        slots[n]=tile
        changed=true
        const offset=row*PER*WIDTH+col*PER
        if(tile)paintBank(tile,level*100,data,offset,dry)
        else for(let r=0;r<PER;r++)data.fill(0,4*(offset+r*WIDTH),4*(offset+r*WIDTH+PER))
      }
      if(changed)map.needsUpdate=true
    },
    dispose(){map.dispose()}
  }
}
