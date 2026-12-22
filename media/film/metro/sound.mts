import type {MetroSoundFrame} from '../../../src/metro/sound/cues.js'

// Schedule the stock motor, ventilation, door and rail graph at picture time.
export async function render(automation:(MetroSoundFrame|null)[],fps:number){
  const path:string='/metro/sound/index.js'
  const api:typeof import('../../../src/metro/sound/index.js')=await import(path)
  const c=new OfflineAudioContext(2,automation.length*48000/fps,48000)
  let time=0
  Object.defineProperty(c,'currentTime',{get:()=>time})
  const graph=api.createMetroSound(c as unknown as AudioContext,c.destination,c.destination,()=>{})
  automation.forEach((frame,i)=>{
    time=i/fps
    if(frame)graph.update(frame)
    else if(automation[i-1])graph.silence()
  })
  time=0
  const buffer=await c.startRendering()
  const pcm=new Float32Array(2*buffer.length)
  for(const channel of [0,1]){
    const samples=buffer.getChannelData(channel)
    for(let i=0;i<samples.length;i++)pcm[i*2+channel]=samples[i]
  }
  Object.assign(window,{pcm})
  return pcm.byteLength
}
