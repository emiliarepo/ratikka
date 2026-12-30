import {InstancedMesh,type BufferAttribute,type BufferGeometry,type InterleavedBufferAttribute,type Object3D,type Texture} from 'three'
import {sizeOf} from '../cold.js'
import {canvasOf,drawnSize,shrunk} from '../drawn.js'

// Whatever goes to the graphics card travels as a copy, which goes away once the card has done the work that it was sent
// with. A street that arrives brings a hundred shapes and pictures, and in one picture they were 20 MB. On an iPhone those
// copies count for the 300 MB that iOS leaves the graphics process.

/** Bytes that may be on their way at the same time. */
const WAY=3*2**20
/** Bytes of a few shapes that may go together. One larger shape goes alone. */
const TOGETHER=2**20
/** A lamp or a sign is not worth a wait. */
const SMALL=2**15
/** Bytes a second that a standing player gets, and more for each metre a second. A ride through the centre needs 6 MB a
 * second at 40 km/h and 9 at 80. */
const RATE=8*2**20
const FASTER=.4*2**20
/** After a start or a jump, which send all at once, new shapes wait no longer than for this many bytes. */
const DEBT=4*2**20

/** Safari keeps a picture that the page paints for a second after it was sent: its canvas, and about two more copies of
 * what was sent. At four times the speed a street brought 15 MB of signs in one second, and the graphics process of an
 * iPhone grew by 48 MB. So many bytes may be kept like that at a time. A larger picture goes when little else is there. */
const PAINTED=16*2**20
const KEPT=1000

/** Three's books on what the graphics card holds. `get` opens an empty entry, on which Three fails when the shape goes. */
export interface Books {
  _attributes:{has(of:object):boolean;update(of:object,kind:number):void}
  _textures:{has(map:Texture):boolean;get(map:Texture):{version?:number};updateTexture(map:Texture,...rest:unknown[]):unknown}
  /** Sends the lists of a shape that the shader of this draw reads, and no others. */
  _geometries:{updateForRender(drawn:{geometry:BufferGeometry;scene:{overrideMaterial?:unknown}}):void}
}
type Numbers=BufferAttribute|InterleavedBufferAttribute
const listOf=(a:Numbers)=>('data' in a?a.data:a) as BufferAttribute
const wide=(map:Texture)=>{
  const {data}=map.image as {data?:ArrayBufferView}
  return data?.byteLength
}
/** The bytes of a picture. Looking at one that the page draws would paint it. */
function weight(map:Texture){
  const drawn=drawnSize(map)
  if(drawn!==undefined||canvasOf(map.source))return 4*(drawn??0)
  const image=map.image as {width?:number;height?:number}|null
  return image?wide(map)??4*(image.width??0)*(image.height??0):0
}

/** What Safari keeps for a while of a picture that the page paints. Nothing for any other. */
function painted(map:Texture,halvings=shrunk(map).halvings){
  const full=drawnSize(map)
  if(full!==undefined)return 4*full*(1+2/4**halvings)
  const image=map.image as Partial<HTMLCanvasElement>|null|undefined
  return image&&typeof image==='object'&&'getContext' in image?12*(image.width??0)*(image.height??0):0
}

/** Lets new shapes and pictures go to a phone's graphics card a few at a time. */
export class Sending {
  /** Bytes sent in this frame, and those of earlier frames that the card has not confirmed. */
  private frame=0
  private way=0
  /** Bytes sent ahead of the even stream. */
  private owed=0
  private last=0
  /** Metres a second at which the eye moves. */
  speed=0
  private metres=0
  /** Something had to wait, and when pictures that are kept were last asked to take it in. */
  private waited=false
  private asked=0
  /** Shapes that were drawn in their own paint, and those that a shadow was drawn of. The card then has all that is read of them. */
  private readonly drawn=new WeakSet<BufferGeometry>()
  private readonly cast=new WeakSet<BufferGeometry>()
  /** What was painted of late, as [when, bytes]. */
  private kept:[number,number][]=[]
  constructor(private readonly books:Books,private readonly arrived:()=>Promise<void>,private readonly again=()=>{}){
    const {_attributes,_textures,_geometries}=books,{update}=_attributes,{updateTexture}=_textures,{updateForRender}=_geometries
    _attributes.update=(list,kind)=>{
      const fresh=!_attributes.has(list)
      update.call(_attributes,list,kind)
      if(fresh&&'array' in list)this.frame+=sizeOf(list as BufferAttribute)
    }
    _textures.updateTexture=(map,...rest)=>{
      const fresh=!map.isRenderTargetTexture&&!(_textures.has(map)&&_textures.get(map).version!==undefined)?weight(map):0
      this.frame+=fresh
      if(!map.isRenderTargetTexture&&(!_textures.has(map)||_textures.get(map).version!==map.version)){
        const bytes=painted(map)
        if(bytes)this.kept.push([this.last,bytes])
      }
      return updateTexture.call(_textures,map,...rest)
    }
    _geometries.updateForRender=drawn=>{
      updateForRender.call(_geometries,drawn)
      ;(drawn.scene.overrideMaterial?this.cast:this.drawn).add(drawn.geometry)
    }
  }
  /** Must these bytes wait for a later frame? What is large goes when little else is on its way. */
  private waits(bytes:number){
    const all=this.way+this.frame,owed=this.owed+this.frame
    return bytes>SMALL&&(owed>TOGETHER/2||all>WAY/4&&all+bytes>WAY)
  }
  /** Bytes of this shape that have yet to go to the card, for its own paint or for its `shadow`. No shader may read some of its
   * lists. Three keeps those off the card, so a shape that was drawn has nothing left to send, or it would wait again and
   * again and blink. */
  bytes(o:Object3D,shape:BufferGeometry,shadow=false){
    const {_attributes}=this.books,{attributes,index}=shape,{position}=attributes as Record<string,Numbers|undefined>
    const complete=(this.drawn.has(shape)||shadow&&this.cast.has(shape))&&!!position&&_attributes.has(listOf(position))
    let bytes=0
    const count=(list:BufferAttribute)=>{if(!_attributes.has(list))bytes+=sizeOf(list)}
    if(!complete){
      for(const key in attributes)count(listOf(attributes[key]))
      if(index)count(listOf(index))
    }
    if(o instanceof InstancedMesh){
      count(o.instanceMatrix)
      if(o.instanceColor)count(o.instanceColor)
    }
    return bytes
  }
  /** Must this shape wait? One that is on the card already never does. `more` goes with it. */
  shape(o:Object3D,shape:BufferGeometry,more=0,shadow=false){
    // When nothing is owed and little is in flight, `waits(bytes)` is false for every size.
    if(more===0&&this.owed+this.frame<=TOGETHER/2&&this.way+this.frame<=WAY/4)return false
    const bytes=this.bytes(o,shape,shadow)
    const waits=bytes>0&&(this.waits(bytes+more)||more>0&&bytes+more>TOGETHER)
    this.waited||=waits
    return waits
  }
  /** The eye went this far since its last picture. */
  travelled(metres:number){this.metres+=metres}
  picture(map:Texture){return this.waits(weight(map))}
  /** Must this picture wait before the page paints it? Everybody who paints during a ride asks here, however near it is. */
  paint(map:Texture,halvings?:number){
    const bytes=painted(map,halvings),all=this.kept.reduce((sum,[,one])=>sum+one,0)
    return bytes>SMALL&&all>PAINTED/4&&all+bytes>PAINTED
  }
  /** Call once a frame, before anything is sent. */
  step(now:number){
    const {frame}=this
    const seconds=Math.min(.1,(now-this.last)/1000)
    if(seconds>0)this.speed+=(this.metres/seconds-this.speed)*Math.min(1,2*seconds)
    this.metres=0
    this.owed=Math.max(0,Math.min(DEBT,this.owed+frame)-(RATE+FASTER*this.speed)*seconds)
    this.last=now
    while(this.kept.length&&now-this.kept[0][0]>=KEPT)this.kept.shift()
    // The shadows of what stands still are drawn once. Four times a second is enough to fill their gaps.
    if(this.waited&&now-this.asked>250){
      this.waited=false
      this.asked=now
      this.again()
    }
    if(!frame)return
    this.frame=0
    this.way+=frame
    const there=()=>{this.way-=frame}
    void this.arrived().then(there,there)
  }
}
