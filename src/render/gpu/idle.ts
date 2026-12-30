import {CanvasTexture,type BufferAttribute,type BufferGeometry,type InterleavedBufferAttribute,type Material,type Texture} from 'three'

/** Three's books on the shapes that the graphics card holds. */
export interface Shapes {_geometries:{has(shape:BufferGeometry):boolean}}
/** Three's books on the pictures that the graphics card holds. */
export interface Pictures {_textures:{has(map:Texture):boolean;get(map:Texture):{initialized?:boolean;onDispose?:()=>void}}}
/** Seconds without a drawing after which a shape is taken off the card. */
const REST=30
/** Metres that the eye has gone on since the last drawing, after which a shape goes sooner. At four times
 * the speed half a minute is a kilometre and a half of streets. At the ordinary speed the time comes first. */
const PASSED=400
/** Seconds between two looks for shapes to take off. */
const LOOK=3
/** Milliseconds of a frame for shapes that come back. One shape comes back in any case. */
const SHARE=4
/** Seconds between two looks for such shapes. */
const PAUSE=5
/** Milliseconds of a frame for shapes that leave. A street has a hundred, and all at once they stop a phone for a moment. */
const LEAVE=2

interface Eye {matrixWorld:{elements:ArrayLike<number>}}

/** What a phone has built ahead or once passed would stay on its graphics card
 * until the city lets go of it, and phones close a page that takes too much. This
 * takes shapes off the card that have not been drawn for a while. The numbers stay
 * in the page and the shaders with their materials, so they come back when they are next in view. */
export class Idle {
  /** Seconds of drawing. It stands still while the page does. */
  private clock=0
  private before=NaN
  private due=LOOK
  private x=0
  private z=0
  private readonly held=new Map<BufferGeometry,{at:number;x:number;z:number}>()
  private readonly away=new WeakSet<BufferGeometry>()
  private spent=0
  /** Frames in which all that comes back may come at once. */
  private hurry=0
  constructor(private readonly three:Shapes,private readonly letGo:(shape:BufferGeometry)=>void,private readonly now=()=>performance.now()){}

  /** The player's camera. Only this one tells where the player is. Mirrors have another, and the one that puts the finished
   * picture on the screen stands in the middle of the map. */
  eye:Eye|undefined

  /** These are drawn or made ready now. */
  drawn(list:readonly {geometry:BufferGeometry}[],eye?:Eye){
    if(eye&&eye===this.eye){
      this.x=eye.matrixWorld.elements[12]
      this.z=eye.matrixWorld.elements[14]
    }
    const {clock:at,x,z}=this
    for(const {geometry} of list){
      const seen=this.held.get(geometry)
      if(seen){seen.at=at;seen.x=x;seen.z=z}
      else this.held.set(geometry,{at,x,z})
    }
  }
  /** Was this taken off, and has it not come back yet? */
  gone(shape:BufferGeometry){return this.away.has(shape)}
  /** Has this frame done enough for shapes that come back? The rest can wait for the next. */
  get full(){return !this.hurry&&this.spent>=SHARE}
  /** This one is back on the card, and took so many milliseconds. */
  back(shape:BufferGeometry,ms:number){
    this.away.delete(shape)
    this.spent+=ms
  }
  /** Call once a frame, with the time in milliseconds. */
  step(now:number){
    this.spent=0
    if(this.hurry)this.hurry--
    if(now>this.before)this.clock+=Math.min((now-this.before)/1000,.1)
    this.before=now
    if(this.clock<this.due)return
    // Go on in the next frame when there is more.
    if(this.release(REST,LEAVE))this.due=this.clock+LOOK
  }
  /** Nothing will be drawn for a while. The first picture after that has it all again. */
  rest(){
    this.release()
    this.hurry=2
  }
  /** Take off what was not drawn for this many seconds, or is far behind. All of it without a number.
   * Stops after so many milliseconds, and says whether it is done. */
  release(rest=0,longest=Infinity){
    const {held,three:{_geometries}}=this,old:BufferGeometry[]=[],used=new Set<object>()
    const lists=({attributes,index}:BufferGeometry)=>[...Object.values(attributes),...index?[index]:[]].map((a:BufferAttribute|InterleavedBufferAttribute)=>'data' in a?a.data:a)
    for(const [shape,{at,x,z}] of held){
      if(!_geometries.has(shape))held.delete(shape)
      else if(at<=this.clock-rest||Math.hypot(x-this.x,z-this.z)>PASSED)old.push(shape)
      else for(const list of lists(shape))used.add(list)
    }
    const until=this.now()+longest
    for(const shape of old){
      // The parts of a tram share their numbers.
      if(lists(shape).some(list=>used.has(list)))continue
      held.delete(shape)
      this.away.add(shape)
      this.letGo(shape)
      if(this.now()>=until)return false
    }
    return true
  }
}

/** Metres from where a picture was last in view before it may go. Stations ahead are made ready from 450 m. */
const BEHIND=300

/** Takes canvas pictures off the graphics card once they are out of view and far behind, so that the
 * signs of every station on the way do not add up to hundreds of megabytes. A `drawnPicture` paints
 * itself again for its next upload, and other canvases keep their pixels. */
export class IdlePictures {
  private clock=0
  private before=NaN
  private due=PAUSE
  private readonly held=new Map<CanvasTexture,{at:number;x:number;z:number}>()
  private readonly left=new WeakSet<Material>()
  private readonly read=new WeakSet<object>()
  /** What the shaders of a material read besides its own maps, such as the sign that shines in a floor. */
  private readonly inShaders=new WeakMap<Material,Set<CanvasTexture>>()
  private x=0
  private z=0
  /** How many pictures were taken off so far. */
  taken=0
  private readonly users=new WeakMap<CanvasTexture,Set<Material>>()
  private readonly mats=new WeakMap<Material,{version:number;maps:readonly CanvasTexture[]}>()
  constructor(
    private readonly three:Pictures,
    private readonly restSeconds:number,
    private readonly onEvict:(materials:ReadonlySet<Material>)=>void,
  ){}

  /** Three opens an empty record for every picture that somebody asks about. */
  there(map:Texture){
    const {_textures}=this.three
    return _textures.has(map)&&!!_textures.get(map).initialized
  }

  private mapsOf(material:Material){
    const cached=this.mats.get(material)
    if(cached&&cached.version===material.version)return cached.maps
    const maps=[...this.inShaders.get(material)??[]]
    for(const value of Object.values(material) as unknown[]){
      if(value instanceof CanvasTexture&&!value.isRenderTargetTexture&&!maps.includes(value))maps.push(value)
    }
    this.mats.set(material,{version:material.version,maps})
    for(const map of maps){
      let set=this.users.get(map)
      if(!set)this.users.set(map,set=new Set())
      if(!set.has(material)){
        set.add(material)
        const drop=()=>{
          set.delete(material)
          material.removeEventListener('dispose',drop)
        }
        material.addEventListener('dispose',drop)
      }
    }
    return maps
  }

  /** Look once at what a drawn shape is bound to. */
  bound(record:object,material:Material,groups:readonly object[]){
    if(this.read.has(record))return
    this.read.add(record)
    for(const {bindings} of groups as readonly {bindings:readonly {texture?:unknown}[]}[])for(const {texture} of bindings){
      if(!(texture instanceof CanvasTexture)||texture.isRenderTargetTexture||this.mapsOf(material).includes(texture))continue
      let more=this.inShaders.get(material)
      if(!more)this.inShaders.set(material,more=new Set())
      more.add(texture)
      this.mats.delete(material)
      this.mapsOf(material)
    }
  }

  /** Was a picture of this material taken off, and is it not back yet? */
  gone(material:Material){
    if(!this.left.has(material))return false
    if(this.mapsOf(material).some(map=>map.version>0&&!this.there(map)))return true
    this.left.delete(material)
    return false
  }

  /** The canvas pictures of these materials are in view, from this eye. */
  drawn(list:readonly {material:Material}[],eye?:{matrixWorld:{elements:ArrayLike<number>}}){
    if(eye){
      this.x=eye.matrixWorld.elements[12]
      this.z=eye.matrixWorld.elements[14]
    }
    let prev:Material|undefined
    for(let i=0;i<list.length;i++){
      const {material}=list[i]
      if(material===prev)continue
      prev=material
      const maps=this.mapsOf(material)
      for(let j=0;j<maps.length;j++){
        const map=maps[j]
        if(!map.version)continue
        const seen=this.held.get(map)
        if(seen){seen.at=this.clock;seen.x=this.x;seen.z=this.z}
        else this.held.set(map,{at:this.clock,x:this.x,z:this.z})
      }
    }
  }

  /** Call once a frame, with the time in milliseconds. */
  step(now:number){
    if(now>this.before)this.clock+=Math.min((now-this.before)/1000,.1)
    this.before=now
    if(this.clock<this.due)return
    this.due=this.clock+PAUSE
    this.release(this.restSeconds)
  }

  /** Take this off for one that `send` puts in its place at once. */
  renew(map:CanvasTexture,send:()=>void){
    if(!this.there(map))return
    this.three._textures.get(map).onDispose?.()
    send()
    const users=this.users.get(map)
    if(users?.size)this.onEvict(users)
  }

  /** Take off what was not drawn for this many seconds and is far behind. All of it without a number. */
  release(rest=0){
    const {held,three:{_textures}}=this,cutoff=this.clock-rest
    for(const [map,{at,x,z}] of held){
      if(!this.there(map)){
        held.delete(map)
        continue
      }
      if(rest>0&&(at>cutoff||Math.hypot(x-this.x,z-this.z)<BEHIND))continue
      held.delete(map)
      _textures.get(map).onDispose?.()
      this.taken++
      const users=this.users.get(map)
      if(!users?.size)continue
      for(const material of users)this.left.add(material)
      this.onEvict(users)
    }
  }
}
