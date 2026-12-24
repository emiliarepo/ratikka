import type {BufferAttribute,BufferGeometry,InterleavedBufferAttribute} from 'three'

/** Three's books on the shapes that the graphics card holds. */
export interface Shapes {_geometries:{has(shape:BufferGeometry):boolean}}
/** Seconds without a drawing after which a shape is taken off the card. */
const REST=30
/** Milliseconds of a frame for shapes that come back. One shape comes back in any case. */
const SHARE=4
/** Seconds between two looks for such shapes. */
const PAUSE=5

/** What a phone has built ahead or once passed would stay on its graphics card
 * until the city lets go of it, and phones close a page that takes too much. This
 * takes shapes off the card that have not been drawn for a while. The numbers stay
 * in the page and the shaders with their materials, so they come back when they are next in view. */
export class Idle {
  /** Seconds of drawing. It stands still while the page does. */
  private clock=0
  private before=NaN
  private due=PAUSE
  private readonly held=new Map<BufferGeometry,number>()
  private readonly away=new WeakSet<BufferGeometry>()
  private spent=0
  /** Frames in which all that comes back may come at once. */
  private hurry=0
  constructor(private readonly three:Shapes,private readonly letGo:(shape:BufferGeometry)=>void){}

  /** These are drawn or made ready now. */
  drawn(list:readonly {geometry:BufferGeometry}[]){
    for(const {geometry} of list)this.held.set(geometry,this.clock)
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
    this.due=this.clock+PAUSE
    this.release(REST)
  }
  /** Nothing will be drawn for a while. The first picture after that has it all again. */
  rest(){
    this.release()
    this.hurry=2
  }
  /** Take off what was not drawn for this many seconds. All of it without a number. */
  release(rest=0){
    const {held,three:{_geometries}}=this,old:BufferGeometry[]=[],used=new Set<object>()
    const lists=({attributes,index}:BufferGeometry)=>[...Object.values(attributes),...index?[index]:[]].map((a:BufferAttribute|InterleavedBufferAttribute)=>'data' in a?a.data:a)
    for(const [shape,at] of held){
      if(!_geometries.has(shape))held.delete(shape)
      else if(at<=this.clock-rest)old.push(shape)
      else for(const list of lists(shape))used.add(list)
    }
    for(const shape of old){
      // The parts of a tram share their numbers.
      if(lists(shape).some(list=>used.has(list)))continue
      held.delete(shape)
      this.away.add(shape)
      this.letGo(shape)
    }
  }
}
