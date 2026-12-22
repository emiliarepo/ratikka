import type {Player} from '../../../src/main.js'
import type {underground} from '../../../src/scene/metro-world.js'
import type {MetroSoundFrame} from '../../../src/audio/metro/cues.js'

interface Take {
  name:string
  index:number
  view:MetroSoundFrame['view']
  seconds:number
  offset:number
  fov:number
  angle:number[]
  pan:number[]
  eye?:number[]
  look?:number[]
  dolly?:number[]
}

export async function setup(){
  const app:Player|undefined=window.ratikka
  if(!app?.stage.metro)throw Error('Missing metro pack')
  app.loading=true
  const path:string='/scene/metro-world.js'
  const game:{underground:typeof underground}=await import(path)
  const {stage,settings}=app
  const servicePath:string="/travel/metro/service.js"
  const api:typeof import("../../../src/travel/metro/service.js")=await import(servicePath)
  const subway={data:stage.metro!,service:api.metroService(stage.metro!)}
  const {display,city}=stage
  const world=game.underground(subway.data,subway.service,settings,undefined,()=>{},42,stage)
  const {journey:j,camera}=world
  const fps=30
  display.setPixelRatio(1)
  Object.assign(settings,{weather:'clear',season:'summer',muted:true})
  const audio:MetroSoundFrame[]=[]
  let shot:Take, startTime=0, speed=0
  async function start(t:Take){
    const central=subway.data.stations.findIndex(s=>s.fi==='Rautatientori')
    if(central<0)throw Error('Missing Central Station')
    shot={...t,index:t.index+central-2}
    audio.length=0
    const {index,offset,name}=shot
    settings.fov=t.fov
    j.start({direction:0,index:central,time:12*3600,mode:'ride',line:'M1'})
    const f=j.train!
    const call=f.run.calls[index]
    startTime=(offset<0?call.arrive:call.depart)+f.offset+offset
    if(name==='sun'){
      while(j.train!.s<subway.data.directions[0].surface![0]-115)j.advance(1/fps,{})
      startTime=j.clock
    }
    if(t.view==='platform'){
      // Seed 42's reunion starts after two seconds of the 90 s scene cycle.
      if(name==='friends')startTime=(Math.floor(startTime/90)-1)*90-29.62878+(t.seconds<4?3.9:2)
      j.start({mode:'walk',direction:0,index,time:startTime})
      if(name==='board'){
        j.wait(0)
        j.person.z-=1.1
        j.person.x+=.85
        startTime=j.clock
        if(!j.canBoard())throw Error('Door out of reach')
      }
    }else if(startTime>j.clock)j.advance(startTime-j.clock,{})
    world.reset()
    speed=j.train?.speed??0
    render(0)
    if(index>=central+3){
      const {x,z}=camera.position
      await city.prepare({x,z,tx:stage.forward.x,tz:stage.forward.z},undefined,true)
    }
    audio.length=0
    return [j.clock,j.train?.s,j.route.pose(j.route.stops[index].s),f.run.trip.line,display.domElement.width]
  }
  function render(i:number){
    const t=shot,u=i/(t.seconds*fps-1),q=u*(.65+.35*u*(3-2*u))
    const dt=startTime+i/fps-j.clock
    if(dt>.000001)j.advance(dt,{})
    world.choose(t.view)
    if(t.eye&&t.look){
      const [x,y,z]=t.eye.map((v,k)=>v+q*(t.dolly?.[k]??0))
      const [a,b,c]=t.look
      Object.assign(j.person,{x,y:y-1.66,z,bearing:Math.atan2(a-x,z-c),pitch:Math.atan2(b-y,Math.hypot(a-x,c-z))})
    }else if(j.walking){
      j.person.pitch=-.22+.12*q
      j.person.bearing=Math.PI+.42*(1-q)
    }else world.look(t.angle[0]+q*t.pan[0],t.angle[1]+q*t.pan[1])
    world.render(display,1/fps,true)
    const f=j.train??j.frames(0).find(row=>Math.abs(row.s-j.route.stops[t.index].s)<200)
    const s=f?.s??0,r=j.route,a=r.pose(s-5),b=r.pose(s+5)
    const v=f?.speed??0
    const gap=Math.min(...r.stops.map(stop=>Math.abs(stop.s-s)))
    audio.push({view:t.view,dt:1/fps,clock:j.clock,speed:v,doors:f?.doors??0,
      acceleration:Math.max(-1.6,Math.min(1.6,(v-speed)*fps)),calls:false,
      curvature:Math.hypot(a.tx-b.tx,a.tz-b.tz)/10,station:Math.min(1,Math.max(0,(80-gap)/31)),
      distance:j.walking?Math.max(1,gap-44):0,pan:0})
    speed=v
    if(stage.gl.getError()||city.failed.size||stage.gl.isContextLost())throw Error(t.name)
    if(t.name==='board'&&i===t.seconds*fps-1&&!j.board())throw Error('Boarding failed')
    return display.domElement.toDataURL('image/jpeg',.98).split(',')[1]
  }
  return {start,render,audio}
}
