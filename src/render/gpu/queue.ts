/** Frames that the card of a phone may still have to finish when the next one starts. For each it keeps every corner in
 * view, up to 20 MB. With one the card stands idle until the page hears of it, and draws a third of the pictures. */
const FRAMES=2
/** A card that has said nothing for so many milliseconds holds nobody up until it speaks again. */
const PATIENCE=500

export class FrameQueue{
  private waiting=0
  private heard=0
  private silent=false
  private due=true
  private emptying=false
  constructor(private readonly drawn:()=>Promise<unknown>){}
  /** Should this picture be left out? */
  full(now:number){
    if(this.due||this.silent||this.waiting<(this.emptying?1:FRAMES))return false
    this.silent=now-this.heard>=PATIENCE
    return !this.silent
  }
  /** Leave pictures out until the card has finished all it was given. */
  drain(){this.emptying=true}
  /** Has it finished, as far as it says? */
  get empty(){return !this.waiting||this.silent}
  /** The next picture may not be left out: the canvas is empty, or a cover waits for it. */
  owe(){this.due=true}
  /** Call after each picture. */
  add(now:number){
    this.due=false
    if(this.empty)this.emptying=false
    if(!this.waiting)this.heard=now
    this.waiting++
    const done=()=>{
      this.waiting--
      this.silent=false
      this.heard=performance.now()
    }
    this.drawn().then(done,done)
  }
}
