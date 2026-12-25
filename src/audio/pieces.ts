// A decoded track takes 50 MB. This plays an MP3 of equal frames in pieces of 15 seconds, two at a time.
// Neighbouring pieces share some frames. Every decoder leaves out or adds a different number of samples
// at the start of a file, so the shared part is compared to find where the next piece goes on.
const SAMPLES=1152,PIECE=620,SHARED=10,FADE=.01,WINDOW=2048,REACH=3600
const RATES=[44100,48000,32000],KBITS=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320]

export interface Sound {readonly duration:number}
interface Samples extends Sound {readonly sampleRate:number,readonly length:number,readonly numberOfChannels:number,getChannelData(channel:number):Float32Array}
export type GainControl=Pick<AudioParam,'value'> & {
  cancelScheduledValues(time:number):unknown
  setTargetAtTime(value:number,time:number,constant:number):unknown
}
interface Fade extends GainControl {
  setValueAtTime?(value:number,time:number):unknown
  linearRampToValueAtTime?(value:number,time:number):unknown
}
export interface CueGain<Node> {
  gain:Fade
  connect(destination:Node):Node
  disconnect():void
}
export interface CueSource<Buffer,Node> {
  buffer:Buffer|null
  connect(destination:Node):{connect(destination:Node):unknown}
  onended:((event:Event)=>void)|null
  start(when?:number,offset?:number,duration?:number):void
  stop(when:number):void
  disconnect():void
}
export interface PlayerContext<Buffer extends Sound,Node> {
  readonly currentTime:number
  decodeAudioData(bytes:ArrayBuffer):Promise<Buffer>
  createGain():Node & CueGain<Node>
  createBufferSource():CueSource<Buffer,Node>
}

/** Where every frame starts, and where the last one ends. Empty for a file that is not made of plain MPEG-1 Layer III frames. */
export function framesOf(bytes:Uint8Array){
  const tag=bytes[0]===0x49&&bytes[1]===0x44&&bytes[2]===0x33
  const starts:number[]=[]
  let at=tag?10+(bytes[6]<<21|bytes[7]<<14|bytes[8]<<7|bytes[9]):0,rate=0
  while(at+4<=bytes.length&&bytes[at]===255&&(bytes[at+1]&0xfe)===0xfa){
    const own=RATES[bytes[at+2]>>2&3],kbits=KBITS[bytes[at+2]>>4]
    if(!own||!kbits||rate&&own!==rate)return {starts:[],rate:0}
    rate=own
    starts.push(at)
    at+=Math.floor(144000*kbits/rate)+(bytes[at+2]>>1&1)
  }
  if(at>bytes.length)return {starts:[],rate:0}
  return {starts:[...starts,at],rate}
}

/** The place in `next` that sounds like `last` does at `at`, near `guess`. */
export function joint(last:Float32Array,at:number,next:Float32Array,guess:number,reach:number){
  let loud=0
  for(let i=0;i<WINDOW;i++)loud+=Math.abs(last[at+i])
  // Silence fits everywhere.
  if(!(loud>WINDOW*1e-4))return undefined
  let least=loud*.05,found:number|undefined
  for(let n=0;n<=2*reach;n++){
    const from=guess+(n%2?-(n+1)/2:n/2)
    if(from<0||from+WINDOW>next.length)continue
    let off=0
    for(let i=0;i<WINDOW&&off<least;i++)off+=Math.abs(last[at+i]-next[from+i])
    if(off<least){least=off;found=from}
  }
  return found
}

const hasSamples=(sound:Sound):sound is Samples=>'getChannelData' in sound&&'sampleRate' in sound
type Piece<Buffer>={buffer:Buffer & Samples,from:number}

/** Looks like one source to the score. */
export class PiecedSource<Buffer extends Sound,Node> implements CueSource<Buffer,Node> {
  onended:((event:Event)=>void)|null=null
  buffer:Buffer|null=null
  readonly duration:number
  private output?:Node
  private playing=new Map<CueSource<Buffer,Node>,Buffer & Samples>()
  private stopAt=Infinity
  private finished=false
  /** When the piece with this number goes on from the one before it. */
  private time=0
  private index=0
  private shift:number|undefined

  private constructor(private ctx:PlayerContext<Buffer,Node>,private bytes:ArrayBuffer,private starts:readonly number[],
                      private rate:number,private piece:Piece<Buffer>,private next:Piece<Buffer>|undefined){
    this.duration=(starts.length-1)*SAMPLES/rate
    this.buffer=piece.buffer
  }

  /** Nothing when this file has to be decoded as a whole. */
  static async open<Buffer extends Sound,Node>(ctx:PlayerContext<Buffer,Node>,bytes:ArrayBuffer){
    const {starts:all,rate}=framesOf(new Uint8Array(bytes))
    // The first frame is about the file. With it a decoder cuts the beginning, by a part of a sample after a change of rate.
    const starts=all.slice(1)
    if(starts.length-1<PIECE*2)return undefined
    const buffer=await ctx.decodeAudioData(bytes.slice(starts[0],starts[PIECE+SHARED]))
    if(!hasSamples(buffer))return undefined
    const source=new PiecedSource<Buffer,Node>(ctx,bytes,starts,rate,{buffer,from:0},undefined)
    source.next=await source.read(1,source.piece)
    return source.next&&source
  }

  /** Bytes in memory. */
  get held(){
    const buffers=new Set([...this.playing.values(),this.piece.buffer,...this.next?[this.next.buffer]:[]])
    let bytes=this.bytes.byteLength
    for(const buffer of this.finished?[]:buffers)bytes+=buffer.length*buffer.numberOfChannels*4
    return bytes
  }

  private get last(){return Math.ceil((this.starts.length-1)/PIECE)-1}

  private async read(index:number,before:Piece<Buffer>):Promise<Piece<Buffer>|undefined>{
    const {starts}=this,first=index*PIECE-SHARED,end=Math.min(starts.length-1,(index+1)*PIECE+SHARED)
    const buffer=await this.ctx.decodeAudioData(this.bytes.slice(starts[first],starts[end]))
    if(!hasSamples(buffer))return undefined
    const {sampleRate}=buffer,scale=sampleRate/this.rate,guess=Math.round(SHARED*SAMPLES*scale)
    const at=before.from+Math.round(PIECE*SAMPLES*scale)
    const known=this.shift
    let from=joint(before.buffer.getChannelData(0),at,buffer.getChannelData(0),guess+(known??0),known===undefined?Math.ceil(REACH*scale):2)
    if(from===undefined&&known!==undefined)from=guess+known
    if(from===undefined)return undefined
    this.shift??=from-guess
    return {buffer,from}
  }

  connect(destination:Node){
    this.output=destination
    return destination as Node & {connect(destination:Node):unknown}
  }

  start(){
    // The next piece needs to know exactly when this one began.
    this.time=this.ctx.currentTime+.02
    this.play(this.piece,true)
    if(this.next)this.follow(this.next)
  }

  private play({buffer,from}:Piece<Buffer>,first=false){
    const {ctx,output}=this
    if(!output)return
    const {sampleRate}=buffer,length=PIECE*SAMPLES/this.rate,last=this.index===this.last
    const late=Math.max(0,ctx.currentTime-this.time),source=ctx.createBufferSource(),gain=ctx.createGain()
    source.buffer=buffer
    if(!first&&!late){
      // Also silent before the ramp, which may begin a rounding error after the source.
      gain.gain.value=0
      gain.gain.setValueAtTime?.(0,this.time)
      gain.gain.linearRampToValueAtTime?.(1,this.time+FADE)
    }
    if(!last){
      gain.gain.setValueAtTime?.(1,this.time+length)
      gain.gain.linearRampToValueAtTime?.(0,this.time+length+FADE)
    }
    source.connect(gain)
    gain.connect(output)
    const index=this.index
    this.playing.set(source,buffer)
    source.onended=event=>{
      source.disconnect()
      gain.disconnect()
      this.playing.delete(source)
      if(this.finished)return
      if(index===this.last||this.stopAt<Infinity&&!this.playing.size){
        this.finished=true
        this.onended?.(event)
      }else if(this.stopAt===Infinity)void this.advance(index+2)
    }
    const offset=from/sampleRate+late
    source.start(this.time+late,offset,Math.max(0,(last?buffer.duration-from/sampleRate:length+FADE)-late))
    if(this.stopAt<Infinity)source.stop(this.stopAt)
  }

  private follow(next:Piece<Buffer>){
    this.time+=PIECE*SAMPLES/this.rate
    this.index++
    this.piece=next
    this.next=undefined
    this.buffer=next.buffer
    this.play(next)
  }

  /** Decode the piece after the one that has just begun. */
  private async advance(index:number){
    if(index>this.last)return
    try{
      const next=await this.read(index,this.piece)
      if(this.stopAt<Infinity||this.finished)return
      if(next)return this.follow(next)
    }catch(error){
      console.warn('The music stops early',error instanceof Error?error.message:error)
    }
    this.finished=true
    this.onended?.(new Event('ended'))
  }

  stop(when:number){
    this.stopAt=when
    for(const source of this.playing.keys())source.stop(when)
  }
  disconnect(){
    this.finished=true
    for(const source of this.playing.keys())source.disconnect()
  }
}
