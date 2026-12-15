import * as T from 'three'
import {createStations,type Station} from '../src/metro/stations/index.js'
import {createBores} from '../src/metro/bore/index.js'
import {alignment,type Direction} from '../src/metro/bore/alignment.js'
import {createM300} from '../src/metro/m300/index.js'

async function daylight(scene:T.Scene,renderer:T.WebGLRenderer,quality:'light'|'high',directions:Direction[],stations:Station[]){
  const {file}=await import('../src/core/files.js')
  const {readSceneData}=await import('../src/view/scene-data.js')
  const {CityView}=await import('../src/view/city.js')
  const {createSky}=await import('../src/view/weather.js')
  const {fitBridges}=await import('../src/bridges/index.js')
  const [metaRaw,pathsRaw,horizonRaw,traffic,walkers]=await Promise.all(
    ['city.json','paths.rc','horizon.rc','traffic.rc','walkers.rc'].map(file))
  const {meta,paths,horizon}=readSceneData(metaRaw,pathsRaw,horizonRaw,traffic,walkers)
  paths.bridges=fitBridges(paths.bridges,paths.routes)
  const sky=createSky(scene,renderer)
  const city=new CityView(scene,meta,paths,horizon,sky,quality==='high'?2:0,false,{directions,stations})
  const mouth={x:1146.8805,z:-2144.463,tx:.985335,tz:.170633}
  await city.prepare(mouth,undefined,true)
  const ctx={season:'summer',weather:'clear',time:43200,clock:43200,hour:12,night:0} as const
  return (camera:T.Camera)=>{
    const forward=camera.getWorldDirection(new T.Vector3())
    sky.update(ctx,camera,forward)
    city.update(camera,forward,ctx)
  }
}

export async function setup(directions:Direction[],stations:Station[],quality:'light'|'high',outdoors=false){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(66,16/9,.025,8000)
  const renderer=new T.WebGLRenderer({antialias:true,logarithmicDepthBuffer:true,preserveDrawingBuffer:true})
  renderer.toneMapping=T.NeutralToneMapping
  renderer.setSize(960,540)
  renderer.setClearColor(0x030407)
  document.body.replaceChildren(renderer.domElement)
  const city=outdoors?await daylight(scene,renderer,quality,directions,stations):undefined
  const interiors=city?undefined:createStations(stations,quality)
  const bores=createBores(directions,stations,quality)
  const hemi=new T.HemisphereLight(0xfffaff,0x9398a1),sun=new T.DirectionalLight(0xfff3dd)
  sun.position.set(6,7,-4)
  const train=createM300()
  if(interiors)scene.add(interiors.group,hemi,sun)
  scene.add(bores.group,train.group)
  return (id:number,index:number,view:string,hz:number)=>{
    const direction=directions[id],track=alignment(direction,stations)
    const station=stations.find(s=>s.id===direction.stops[index].station)!
    train.setDestination('M1',station.fi,station.sv)
    const route={pose(s:number){
      const p=track.pose(s),a=track.pose(s-1),b=track.pose(s+1),len=Math.hypot(b.x-a.x,b.z-a.z)
      return {...p,tx:(b.x-a.x)/len,tz:(b.z-a.z)/len}
    }}
    const hall=track.halls.find(h=>h.station===station.id)
    const mouth=direction.bore?.[1-direction.id]??0
    const {entry,exit}=hall??{entry:{s:mouth},exit:{s:mouth}}
    const platform=view==='platform',tunnel=view==='cab'||view==='curve'
    hemi.intensity=tunnel?.68:1.75
    sun.intensity=tunnel?.42:2.08
    const seat=view==='seat'
    const front=city?mouth+(seat?25:10):seat?entry.s+20:platform?entry.s+10:view==='curve'?entry.s-94:view==='cab'?entry.s-143:view==='exit'?exit.s+8:entry.s-18
    const frames:string[]=[]
    for(let i=0;i<=hz;i++){
      train.update(route,front-44.11-16*(1-i/hz))
      const eye=view==='seat'?train.seat('left'):train.cab()
      if(view==='seat'){
        camera.position.set(eye.x,eye.y,eye.z)
        camera.lookAt(eye.x+eye.tz*4+eye.tx*2,eye.y-.26,eye.z-eye.tx*4+eye.tz*2)
      }else if(platform){
        camera.position.set(...track.world([entry.s+23,2.77,-4]))
        camera.lookAt(...track.world([entry.s+7,2.3,-.24]))
      }else{
        camera.position.set(eye.x,eye.y,eye.z)
        const target=track.pose(front-16*(1-i/hz)+8)
        camera.lookAt(target.x,target.y+1.35,target.z)
      }
      interiors?.update(camera.position)
      bores.update(camera.position)
      if((3*i)%hz===0){
        city?.(camera)
        renderer.render(scene,camera)
        frames.push(renderer.domElement.toDataURL())
      }
    }
    return frames
  }
}
