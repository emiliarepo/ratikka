import {download} from '../../ui/snapshot.js'
import type {Clock} from './clock.js'

/** The pictures of a film in a second, and its bits. Fifteen seconds stay below 10 MB, so that they can be sent from a phone. */
const RATE=30,BITS=4.4e6,SOUND=128e3
const kinds=['video/mp4;codecs=avc1.640033,mp4a.40.2','video/mp4;codecs=avc1.640028,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm']
const kind=()=>typeof MediaRecorder==='undefined'||!('captureStream' in HTMLCanvasElement.prototype)?undefined:kinds.find(k=>MediaRecorder.isTypeSupported(k))
/** Whether this browser can write films of a canvas. */
export const films=()=>!!kind()

/** The night as a film, as tall or as wide as the window, with the clock in it. */
export class Film {
  /** The player wants to have it. */
  wanted=false
  private readonly picture=document.createElement('canvas')
  private readonly pen=this.picture.getContext('2d',{alpha:false})
  private readonly recorder:MediaRecorder
  private readonly parts:Blob[]=[]
  private over=false
  constructor(private readonly from:HTMLCanvasElement,private readonly title:readonly string[],long:number,sound?:MediaStream){
    // Its longer side is this long at most.
    const scale=Math.min(1,long/Math.max(from.width,from.height))
    // Encoders want even numbers.
    this.picture.width=2*Math.round(from.width*scale/2)
    this.picture.height=2*Math.round(from.height*scale/2)
    const stream=this.picture.captureStream(RATE)
    for(const track of sound?.getAudioTracks()??[])stream.addTrack(track)
    this.recorder=new MediaRecorder(stream,{mimeType:kind(),videoBitsPerSecond:BITS,audioBitsPerSecond:SOUND})
    this.recorder.ondataavailable=({data})=>{if(data.size)this.parts.push(data)}
  }
  /** Take the picture that has just been drawn, with this much of the clock. */
  take(clock?:Pick<Clock,'paint'>,share=0){
    const {pen,recorder,picture:{width,height}}=this
    if(!pen||this.over)return
    pen.drawImage(this.from,0,0,width,height)
    clock?.paint(pen,width,height,share)
    // The first picture is there already, so the film never begins with a dark one.
    if(recorder.state==='inactive')recorder.start(1000)
  }
  /** Stop, and keep the film if the player wanted it. */
  async end(){
    if(this.over)return
    this.over=true
    const {recorder,parts,title}=this
    if(recorder.state!=='inactive')await new Promise<void>(resolve=>{recorder.onstop=()=>resolve();recorder.stop()})
    for(const track of recorder.stream.getTracks())track.stop()
    if(!this.wanted||!parts.length)return
    const type=recorder.mimeType.split(';')[0]
    const name=['ratikka',...title].join(' ').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^\w]+/g,'-').toLowerCase()
    download(new File(parts,`${name}.${type.endsWith('mp4')?'mp4':'webm'}`,{type}))
  }
}
