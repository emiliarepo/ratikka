import {InstancedMesh,type BufferAttribute,type BufferGeometry,type InterleavedBufferAttribute,type Object3D,type Texture} from 'three'
import {sizeOf} from '../cold.js'
import {canvasOf,drawnSize} from '../drawn.js'

// Whatever goes to the graphics card travels as a copy, which goes away once the card has done the work that it was sent
// with. A street that arrives brings a hundred shapes and pictures, and in one picture they were 20 MB. On an iPhone those
// copies count for the 300 MB that iOS leaves the graphics process.

/** Bytes that may be on their way at the same time. */
const WAY=3*2**20
/** Bytes that one frame may send. A card that is quick to take them gets 60 MB a second at 60 frames, and 30 at 30. */
const FRAME=2**20

/** Three's books on what the graphics card holds. `get` opens an empty entry, on which Three fails when the shape goes. */
export interface Books {
  _attributes:{has(of:object):boolean;update(of:object,kind:number):void}
  _textures:{has(map:Texture):boolean;get(map:Texture):{version?:number};updateTexture(map:Texture,...rest:unknown[]):unknown}
}
const lists=(o:Object3D,{attributes,index}:BufferGeometry)=>[...Object.values(attributes),...index?[index]:[],
  ...o instanceof InstancedMesh?[o.instanceMatrix,...o.instanceColor?[o.instanceColor]:[]]:[]]
  .map((a:BufferAttribute|InterleavedBufferAttribute)=>'data' in a?a.data:a)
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

/** Lets new shapes and pictures go to a phone's graphics card a few at a time. */
export class Sending {
  /** Bytes sent in this frame, and those of earlier frames that the card has not confirmed. */
  private frame=0
  private way=0
  constructor(private readonly books:Books,private readonly arrived:()=>Promise<void>){
    const {_attributes,_textures}=books,{update}=_attributes,{updateTexture}=_textures
    _attributes.update=(list,kind)=>{
      const fresh=!_attributes.has(list)
      update.call(_attributes,list,kind)
      if(fresh&&'array' in list)this.frame+=sizeOf(list as BufferAttribute)
    }
    _textures.updateTexture=(map,...rest)=>{
      const fresh=!map.isRenderTargetTexture&&!(_textures.has(map)&&_textures.get(map).version!==undefined)?weight(map):0
      this.frame+=fresh
      return updateTexture.call(_textures,map,...rest)
    }
  }
  /** Must these bytes wait for a later frame? What is large goes when little else is on its way. */
  private waits(bytes:number){
    const all=this.way+this.frame
    return bytes>0&&this.frame>0&&this.frame+bytes>FRAME||all>WAY/4&&all+bytes>WAY
  }
  /** Bytes of this shape that are not on the card yet. */
  bytes(o:Object3D,shape:BufferGeometry){
    let bytes=0
    for(const list of lists(o,shape))if(!this.books._attributes.has(list))bytes+=sizeOf(list as BufferAttribute)
    return bytes
  }
  /** Must this shape wait? One that is on the card already never does. `more` goes with it. */
  shape(o:Object3D,shape:BufferGeometry,more=0){
    const bytes=this.bytes(o,shape)
    return bytes>0&&(this.waits(bytes+more)||more>0&&bytes+more>FRAME)
  }
  picture(map:Texture){return this.waits(weight(map))}
  /** Call once a frame, before anything is sent. */
  step(){
    const {frame}=this
    if(!frame)return
    this.frame=0
    this.way+=frame
    const there=()=>{this.way-=frame}
    void this.arrived().then(there,there)
  }
}
