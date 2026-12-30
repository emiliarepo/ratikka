import type {Hit} from './engine/dsp.js'
import {SECTORS} from './engine/midnight.js'
import {S,W,VOICE,VOICES,VOICE_AT} from './engine/packet.js'
import type {SoundFrame} from './frame.js'
import {Packer} from './pack.js'
import {glider} from './voices.js'

/** Sounds that a phone keeps apart. */
const FEW=10

/** The city around the ears. A thread of its own makes the sound, and on a computer the browser turns each one to its side
 * as a head would hear it. That costs a phone too much, so there the thread does it by delay and shade. */
export class Street{
  private node?:AudioWorkletNode
  private closed=false
  private readonly packer:Packer
  private readonly places:PannerNode[]=[]
  /** The bearings of the sky, which are only made in the night of the rockets. */
  private readonly sky:PannerNode[]=[]
  private readonly glide:ReturnType<typeof glider>
  constructor(private readonly c:AudioContext,private readonly out:GainNode,private readonly light:boolean){
    this.packer=new Packer(light?FEW:VOICES)
    this.glide=glider(c)
  }
  async open(){
    const {c,out,light,places}=this
    await c.audioWorklet.addModule(new URL('./engine/worklet.js',import.meta.url))
    if(this.closed)return
    const outputs=light?1:1+VOICES+SECTORS
    // A context that somebody wrapped is not one to the browser, but its nodes know the real one.
    const node=new AudioWorkletNode(out.context,'street',{numberOfInputs:0,numberOfOutputs:outputs,
      outputChannelCount:Array.from({length:outputs},(_,i)=>i?1:2)})
    node.connect(out,0)
    for(let i=1;i<=VOICES&&!light;i++){
      const place=c.createPanner()
      place.panningModel='HRTF'
      // The thread has already made it softer and duller on its way.
      place.rolloffFactor=0
      place.positionZ.value=-1
      node.connect(place,i).connect(out)
      places.push(place)
    }
    this.node=node
  }
  update(frame:SoundFrame){
    const {node,packer,places,glide}=this
    if(!node)return
    const packet=packer.pack(frame)
    for(const [i,{positionX,positionY,positionZ}] of places.entries()){
      const o=VOICE_AT+i*VOICE
      if(!packet[o+S.id])continue
      // Only the way to it counts. Something right at the ear is everywhere.
      const x=packet[o+S.x],y=packet[o+S.y],z=packet[o+S.z],far=Math.hypot(x,y,z)+.3
      glide(positionX,x/far,.03)
      glide(positionY,y/far,.03)
      glide(positionZ,-z/far-.05,.03)
    }
    if(!this.light&&(packet[W.rockets]||this.sky.length))this.turn(node,packet[W.yaw],packet[W.rockets]>0)
    node.port.postMessage(packet)
  }
  /** Each bearing stands still over the city while the head turns. */
  private turn(node:AudioWorkletNode,yaw:number,on:boolean){
    const {c,out,sky,glide}=this
    if(on&&!sky.length)for(let i=0;i<SECTORS;i++){
      const place=c.createPanner()
      place.panningModel='HRTF'
      place.rolloffFactor=0
      node.connect(place,1+VOICES+i).connect(out)
      sky.push(place)
    }
    if(on)for(const [i,{positionX,positionY,positionZ}] of sky.entries()){
      const a=i/SECTORS*2*Math.PI-yaw
      glide(positionX,Math.sin(a),.03)
      glide(positionY,.42,.03)
      glide(positionZ,-Math.cos(a),.03)
    }
  }
  bell(bicycle:boolean){this.node?.port.postMessage(this.packer.ring(bicycle))}
  hit(hits:readonly Hit[]){this.node?.port.postMessage(hits)}
  close(){
    this.closed=true
    this.node?.disconnect()
    this.node=undefined
  }
}
