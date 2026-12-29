import {download} from '../../ui/snapshot.js'
import {LENGTH} from './pace.js'

/** What the picture of a film can be at most, and its rate. */
const WIDE=1920,RATE=30
const kinds=['video/mp4;codecs=avc1.640033,mp4a.40.2','video/mp4;codecs=avc1.640028,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm']
const kind=()=>typeof MediaRecorder==='undefined'||!('captureStream' in HTMLCanvasElement.prototype)?undefined:kinds.find(k=>MediaRecorder.isTypeSupported(k))
/** Whether this browser can write films of a canvas. */
export const films=()=>!!kind()

/** The day as a film, with the line, the stop and the date in a corner. */
export class Film {
  /** The player wants to have it. */
  wanted=false
  private readonly picture=document.createElement('canvas')
  private readonly pen=this.picture.getContext('2d',{alpha:false})
  private readonly recorder:MediaRecorder
  private readonly parts:Blob[]=[]
  constructor(private readonly from:HTMLCanvasElement,private readonly title:readonly string[],sound?:MediaStream){
    const scale=Math.min(1,WIDE/Math.max(from.width,from.height))
    // Encoders want even numbers.
    this.picture.width=2*Math.round(from.width*scale/2)
    this.picture.height=2*Math.round(from.height*scale/2)
    const stream=this.picture.captureStream(RATE)
    for(const track of sound?.getAudioTracks()??[])stream.addTrack(track)
    this.recorder=new MediaRecorder(stream,{mimeType:kind(),videoBitsPerSecond:12e6})
    this.recorder.ondataavailable=({data})=>{if(data.size)this.parts.push(data)}
    this.recorder.start(1000)
  }
  /** Take the picture that has just been drawn, `t` seconds after the camera left. */
  take(t:number){
    const {pen,picture:{width,height}}=this
    if(!pen)return
    pen.drawImage(this.from,0,0,width,height)
    const size=Math.round(Math.min(width,height)*.026),shown=Math.min(1,Math.max(0,t-4)/2,Math.max(0,LENGTH-4-t)/2)
    if(shown<=0)return
    pen.globalAlpha=shown*.9
    pen.fillStyle='#fff'
    pen.shadowColor='rgb(0 0 0/.45)'
    pen.shadowBlur=size*.5
    this.title.forEach((line,i)=>{
      pen.font=`${i?400:600} ${size}px system-ui,sans-serif`
      pen.fillText(line,size*2,height-size*(2+1.45*(this.title.length-1-i)))
    })
    pen.globalAlpha=1
    pen.shadowBlur=0
  }
  /** Stop, and keep the film if the player wanted it. */
  async end(){
    const {recorder,parts,title}=this
    if(recorder.state!=='inactive')await new Promise<void>(resolve=>{recorder.onstop=()=>resolve();recorder.stop()})
    for(const track of recorder.stream.getTracks())track.stop()
    if(!this.wanted||!parts.length)return
    const type=recorder.mimeType.split(';')[0]
    const name=['ratikka',...title].join(' ').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^\w]+/g,'-').toLowerCase()
    download(new File(parts,`${name}.${type.endsWith('mp4')?'mp4':'webm'}`,{type}))
  }
}
