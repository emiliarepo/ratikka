import type {Player} from '../src/main.js'

type View='cab'|'saloon'|'exterior'|'platform'
interface Sample {
  index:number
  time:number
  view:View
  phase:'stop'|'approach'|'between'|'exit'|'boarding'
}

export function setup(){
  const app:Player|undefined=window.ratikka
  if(!app?.metro)throw Error("Start a metro journey first")
  const scene=app.metro
  const {city,forward}=app.stage
  const {journey:j,camera}=scene
  const display=app.stage.display
  app.playing=false
  app.stale=false
  scene.silence()
  function start(direction:0|1){
    j.start({direction,index:0,time:11*3600+5*60,mode:'ride'})
    scene.reset()
    const f=j.train
    if(!f)throw Error('Missing departure')
    const samples:Sample[]=[]
    for(const [index,call] of f.run.calls.entries()){
      const at=(time:number,phase:Sample['phase'],...views:View[])=>{
        for(const view of views)samples.push({index,time:time+f.offset,phase,view})
      }
      at(call.arrive+5,'stop','cab','saloon','exterior')
      if(index===f.run.calls.length-1)break
      const next=f.run.calls[index+1]
      at(call.depart+4,'exit','cab')
      at(Math.floor((call.depart+next.arrive)/2),'between','cab','saloon')
      at(next.arrive-5,'approach','cab','saloon')
    }
    return {samples,trip:f.run.id,names:j.route.stations.map(s=>s.fi)}
  }
  async function frame(hz:number,sample:Sample){
    const {index,phase,view,time}=sample
    const dt=1/hz
    if(view==='platform'){
      j.start({mode:'walk',direction:j.direction,index,time})
    }else{
      const steps=Math.round((time-j.clock)*hz)
      if(steps<0)throw Error('Sample order')
      for(let k=0;k<steps;k++)j.advance(dt,{})
      const f=j.train
      if(!f||Math.abs(j.clock-time)>.0001)throw Error('Lost ride or cadence at '+time+' versus '+j.clock)
      if(phase==='stop'){
        if(f.stop!==index||f.doors<.99||f.speed!==0)throw Error('Closed doors or moving at platform')
      }else if(!f.speed||f.doors)throw Error('Motion check')
    }
    scene.choose(view)
    scene.render(display,dt,true)
    if(city.kalasatama&&camera.position.x>950){
      // These views skip whole minutes between frames. Finish streaming
      // street geometry before comparing two otherwise identical poses.
      const {x,z}=camera.position
      await city.prepare({x,z,tx:forward.x,tz:forward.z},undefined,true)
      scene.render(display,dt,true)
    }
    const {calls,triangles}=display.info.render
    const image=display.domElement.toDataURL('image/png').split(',')[1]
    return {matrix:camera.matrixWorld.toArray(),time:j.clock,s:j.train?.s??null,calls,triangles,image}
  }
  return {start,frame}
}
