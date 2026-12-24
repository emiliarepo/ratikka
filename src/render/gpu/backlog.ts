/** WebKit ends its graphics process when work takes the chip over 3 s, in some versions counted
 * from when it was handed over. So the game never has that much on its way: it hands over a few
 * batches at most, and what loads waits for the chip in between. */
const FEW=3,LATE=300,LONG=1000
/** Milliseconds after which an answer is taken for lost, or the game would stand still for ever. */
const LOST=10_000

/** The work that the graphics chip was given and has not finished. */
export class Backlog {
  /** When each batch was handed over, oldest first. */
  private batches:number[]=[]
  private since:number|undefined
  private longest=0
  /** The longest that a batch took since the page opened, in milliseconds. */
  worst=0
  private newest:Promise<void>=Promise.resolve()
  constructor(private readonly queue:GPUQueue,private readonly now=()=>performance.now()){
    const submit=queue.submit.bind(queue)
    queue.submit=work=>{
      this.since??=now()
      submit(work)
    }
  }
  /** All that was handed over since the last mark is one batch. Once a frame is enough. */
  mark(){
    const {since}=this
    if(since===undefined)return
    this.since=undefined
    this.batches.push(since)
    // The answer waits for a busy page, so the true time can be shorter but never longer.
    const done=()=>{
      const at=this.batches.indexOf(since)
      if(at<0)return
      this.batches.splice(at,1)
      this.note(this.now()-since)
    }
    this.newest=this.queue.onSubmittedWorkDone().then(done,done)
  }
  private note(ms:number){
    this.longest=Math.max(this.longest,ms)
    this.worst=Math.max(this.worst,Math.round(ms))
  }
  /** Milliseconds that the oldest unfinished batch has waited. */
  get age(){
    const now=this.now()
    while(this.batches.length&&now-this.batches[0]>LOST){
      this.batches.shift()
      this.note(LOST)
    }
    return this.batches.length?now-this.batches[0]:0
  }
  /** Should the next frame wait? Never when the chip keeps up. */
  get behind(){
    const {age}=this
    return age>LONG||age>LATE&&this.batches.length>=FEW
  }
  /** Wait until the chip has done all it was given, but not for ever. */
  async caughtUp(patience=LOST){
    this.mark()
    if(!this.batches.length)return
    let timer:ReturnType<typeof setTimeout>|undefined
    await Promise.race([this.newest,new Promise<void>(resolve=>{timer=setTimeout(resolve,Math.max(0,patience))})])
    clearTimeout(timer)
  }
  /** The longest a batch took since the last reading, in milliseconds. */
  read(){
    const longest=Math.round(Math.max(this.longest,this.age))
    this.longest=0
    return longest
  }
}
