async ({automation,fps}:{automation:EspooFrame[];fps:number}) => {
  // Queue the production mix on an offline clock so that rail joints, footsteps
  // and envelopes follow picture time even on a slow rendering machine.
  const source:string='/audio/index.js'
  const {createSoundscape}:{createSoundscape():{
    update(frame:EspooFrame):void;start():Promise<void>;bell():void
  }}=await import(source)
  const offline = new OfflineAudioContext(2,automation.length*48000/fps,48000)
  const Native = window.AudioContext
  let time = 0
  Object.defineProperty(offline,'currentTime',{get:()=>time})
  offline.resume = async () => {}
  Object.assign(window,{AudioContext:function(){return offline}})
  try {
    const mix = createSoundscape()
    mix.update(automation[0])
    await mix.start()
    automation.forEach((frame,i)=>{
      time = i/fps
      mix.update({...frame,time})
      if(i===15*fps || i===73*fps) mix.bell()
    })
    time = 0
    const buffer = await offline.startRendering()
    const channels = [buffer.getChannelData(0),buffer.getChannelData(1)]
    const pcm = new Float32Array(2*buffer.length)
    Object.assign(window,{pcm})
    for(let i=0;i<buffer.length;i++){
      pcm[i*2] = channels[0][i]
      pcm[i*2+1] = channels[1][i]
    }
    return pcm.byteLength
  } finally {window.AudioContext = Native}
}
