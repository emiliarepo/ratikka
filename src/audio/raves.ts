import type {Rave} from '../life/encounters/popups.js'
import {ramp} from './engine/dsp.js'
import type {SoundFrame} from './frame.js'
import {glider} from './voices.js'

/** The music of a stage in the park. It is fetched when somebody comes near, and let go of when they leave. */
export function createRaves(c:AudioContext,master:AudioNode){
  const glide=glider(c)
  let bus:{gain:AudioParam;cutoff:AudioParam;pan:AudioParam;input:GainNode}|undefined
  let active:{set:Rave['set'];request:AbortController;source?:AudioBufferSourceNode}|undefined
  function garden(){
    const input=c.createGain(),filter=c.createBiquadFilter(),side=c.createStereoPanner()
    input.gain.value=0
    filter.Q.value=-.5
    input.connect(filter).connect(side).connect(master)
    return {input,gain:input.gain,cutoff:filter.frequency,pan:side.pan}
  }
  function leave(){
    if(!active)return
    active.request.abort()
    active.source?.stop(c.currentTime+.18)
    active=undefined
    if(bus)glide(bus.gain,0,.025)
  }
  async function play(set:Rave['set'],target:GainNode){
    const request=new AbortController()
    active={set,request}
    try{
      const response=await fetch(new URL('./raves/'+set+'.mp3',import.meta.url),{signal:request.signal})
      if(!response.ok)throw Error('Rave audio '+response.status)
      const buffer=await c.decodeAudioData(await response.arrayBuffer())
      if(request.signal.aborted)return
      const source=c.createBufferSource()
      source.buffer=buffer
      source.loop=true
      source.connect(target)
      source.onended=()=>source.disconnect()
      active.source=source
      source.start()
    }catch(error){
      // Keep a failed booking silent until the next visit instead of fetching every frame.
      if(!request.signal.aborted)console.warn('Cannot play '+set,error)
    }
  }
  /** `outside` is how much of the street the ears get. */
  function hear(cue:SoundFrame['rave'],outside:number){
    if(!cue||cue.distance>=145)return leave()
    const {distance,pan,set}=cue,{input,gain,cutoff,pan:side}=bus??=garden()
    if(active?.set!==set){
      leave()
      void play(set,input)
    }
    const near=(1-ramp(distance,85,145))/(1+(distance/38)**2)
    glide(gain,1.25*near*outside,.07)
    glide(cutoff,480+15500*Math.sqrt(near)*outside)
    glide(side,pan)
  }
  return {hear,leave}
}
