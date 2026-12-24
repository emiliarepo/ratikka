/** WebKit ends its graphics process when work takes the chip over 3 s, in some versions counted
 * from when it was handed over. So the game never has that much on its way: it hands over a few
 * batches at most, and what loads waits for the chip in between. */
const FEW=3,LATE=300,LONG=1000
/** Milliseconds after which an answer is taken for lost, or the game would stand still for ever. */
const LOST=10_000

const words=({least,most}:{least:number;most:number})=>`${Math.round(least)} to ${Math.round(most)} ms`

/** The work that the graphics chip was given and has not finished. */
export class Backlog {
  /** When each batch was handed over and when it was closed, oldest first. */
  private batches:{at:number;closed:number}[]=[]
  private since:number|undefined
  /** The longest that a batch took, in milliseconds. A busy page hears of it late, so the truth lies between
   * the last moment when the page could have heard and had not, and the moment when it heard. */
  private longest={least:0,most:0}
  private worst={least:0,most:0}
  /** When the page last had time to listen. */
  private turned=0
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
    this.turned=this.now()
    if(since===undefined)return
    this.since=undefined
    const batch={at:since,closed:this.turned}
    this.batches.push(batch)
    const done=()=>{
      const i=this.batches.indexOf(batch)
      if(i<0)return
      this.batches.splice(i,1)
      this.note(batch)
    }
    this.newest=this.queue.onSubmittedWorkDone().then(done,done)
  }
  private note({at,closed}:{at:number;closed:number}){
    const least=this.turned>closed?this.turned-at:0,most=this.now()-at
    for(const record of [this.longest,this.worst]){
      record.least=Math.max(record.least,least)
      record.most=Math.max(record.most,most)
    }
  }
  /** Milliseconds that the oldest unfinished batch has waited. */
  get age(){
    const now=this.now()
    while(this.batches.length&&now-this.batches[0].at>LOST)this.note(this.batches.shift()!)
    return this.batches.length?now-this.batches[0].at:0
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
    const listen=setInterval(()=>{this.turned=this.now()},50)
    await Promise.race([this.newest,new Promise<void>(resolve=>{timer=setTimeout(resolve,Math.max(0,patience))})])
    clearTimeout(timer)
    clearInterval(listen)
  }
  /** The longest a batch took since the last reading. */
  read(){
    if(this.batches.length)this.note(this.batches[0])
    const text=words(this.longest)
    this.longest={least:0,most:0}
    return text
  }
  /** The longest since the page opened. */
  get record(){return words(this.worst)}
}
