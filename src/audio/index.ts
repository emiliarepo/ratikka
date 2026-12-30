import {antic,crackle,type Antic} from './antics.js'
import type {SoundFrame} from './frame.js'
import {shellOf} from './pack.js'
import {createRaves} from './raves.js'
import {createSpeech} from './speech.js'
import {Street} from './street.js'
import {glider,seeded,unit} from './voices.js'

export type {Antic} from './antics.js'
export type {Call,Drum,Floor,Placed,Room,Shot,SoundFrame,TramVoice,Wheels} from './frame.js'

/** All sound of the street lives in one context, which the first touch or key makes. `light` is for phones. */
export function createSoundscape(onCaption:(line:string|null)=>void=()=>{},light=false){
  let ctx:AudioContext|undefined,mix:ReturnType<typeof build>|undefined
  let closed=false,unavailable=false,paused=false,pauseId=0
  const random=seeded(612)

  function build(c:AudioContext){
    const master=c.createGain(),glide=glider(c)
    master.gain.value=0
    // A soft knee catches overlapping transients before the destination.
    const guard=c.createDynamicsCompressor()
    guard.threshold.value=-10
    guard.knee.value=6
    guard.ratio.value=10
    guard.attack.value=.002
    guard.release.value=.16
    master.connect(guard).connect(c.destination)
    const voice=c.createGain()
    voice.gain.value=0
    voice.connect(guard)
    const speech=createSpeech(c,voice,onCaption),raves=createRaves(c,master),street=new Street(c,master,light)
    let silent=true,lastBell=-Infinity
    function frame(now:SoundFrame){
      const {muted=false,volume=1,view,doors=0,weather,rave}=now
      silent=muted||volume<=0
      glide(master.gain,silent?0:unit(volume),silent?.006:.035)
      raves.hear(silent?undefined:rave,shellOf(view,doors).gain*(weather==='snow'?.66:1))
      street.update(now)
    }
    return {
      frame,speech,
      /** Speech and music go on without the street if its thread does not start. */
      ready:street.open().then(()=>frame(state)).catch((error:unknown)=>console.warn('Street sound unavailable',error)),
      bell(bicycle:boolean){
        if(c.currentTime-lastBell<.28||silent||paused)return
        lastBell=c.currentTime
        street.bell(bicycle)
      },
      antic(kind:Antic,seconds=1){if(!silent&&!paused)street.hit(antic(kind,seconds,random))},
      crackle(metres:number,seconds:number){if(!silent&&!paused)street.hit(crackle(metres,seconds,random))},
      speaking(volume:number){
        glide(voice.gain,unit(volume),.025)
        return speech
      },
      quiet(tau=.058){
        speech.silence()
        raves.leave()
        glide(master.gain,0,tau)
      },
      dispose(){
        raves.leave()
        speech.dispose()
        street.close()
      }
    }
  }

  let state:SoundFrame={}
  function context(){
    if(closed||unavailable)return
    try{
      return ctx??=new AudioContext()
    }catch{
      unavailable=true
    }
  }
  return {
    context,
    speaking(volume:number){
      if(!mix||paused||ctx?.state!=='running'||!(volume>0)){
        mix?.speech.silence()
        return
      }
      return mix.speaking(volume)
    },
    resetSpeech(){mix?.speech.reset()},
    menu(){
      paused=false
      mix?.quiet()
      state={muted:true}
      mix?.frame(state)
      return ctx?.resume()
    },
    async start(){
      if(closed)return
      unavailable=false
      const audio=context()
      if(!audio)throw new Error('Audio unavailable')
      mix??=build(audio)
      // A phone only lets go of its silence inside the touch itself, so this does not wait for the thread.
      await (paused?audio.suspend():audio.resume())
      await mix.ready
    },
    update(frame:SoundFrame){
      state=frame
      if(!paused)mix?.frame(frame)
    },
    bell(bicycle=false){mix?.bell(bicycle)},
    antic(kind:Antic,seconds?:number){mix?.antic(kind,seconds)},
    /** The current jumps from a frosted wire. */
    crackle(metres:number,seconds:number){mix?.crackle(metres,seconds)},
    async suspend(){
      paused=true
      const id=++pauseId
      if(mix&&ctx?.state==='running'){
        mix.quiet(.005)
        await new Promise<void>(resolve=>setTimeout(resolve,45))
      }
      if(paused&&id===pauseId&&!closed)await ctx?.suspend()
    },
    resume(){
      paused=false
      mix?.frame({...state,dt:0})
      return ctx?.resume()
    },
    dispose(){
      closed=true
      mix?.dispose()
      mix=undefined
      const old=ctx
      ctx=undefined
      return old?.close()
    },
  }
}
