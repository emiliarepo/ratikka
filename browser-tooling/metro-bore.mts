import * as T from 'three'
import {createStations,type Station} from '../src/metro/stations/index.js'
import {createBores} from '../src/metro/bore/index.js'
import {alignment,type Direction} from '../src/metro/bore/alignment.js'
import {createM300} from '../src/metro/m300/index.js'

export function setup(directions:Direction[],stations:Station[],quality:'light'|'high'){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(66,16/9,.025,8000)
  const renderer=new T.WebGLRenderer({antialias:true,logarithmicDepthBuffer:true,preserveDrawingBuffer:true})
  renderer.toneMapping=T.NeutralToneMapping
  renderer.setSize(960,540)
  renderer.setClearColor(0x030407)
  document.body.replaceChildren(renderer.domElement)
  const interiors=createStations(stations,quality),bores=createBores(directions,stations,quality)
  const hemi=new T.HemisphereLight(0xfffaff,0x9398a1),sun=new T.DirectionalLight(0xfff3dd)
  sun.position.set(6,7,-4)
  const train=createM300()
  scene.add(interiors.group,bores.group,train.group,hemi,sun)
  return (id:number,index:number,view:string,hz:number)=>{
    const direction=directions[id],track=alignment(direction,stations)
    const station=stations.find(s=>s.id===direction.stops[index].station)!
    train.setDestination('M1',station.fi,station.sv)
    const route={pose(s:number){
      const p=track.pose(s),a=track.pose(s-1),b=track.pose(s+1),len=Math.hypot(b.x-a.x,b.z-a.z)
      return {...p,tx:(b.x-a.x)/len,tz:(b.z-a.z)/len}
    }}
    const {entry,exit}=track.halls[index]
    const platform=view==='platform',tunnel=view==='cab'||view==='curve'
    hemi.intensity=tunnel?.68:1.75
    sun.intensity=tunnel?.42:2.08
    const front=view==='seat'?entry.s+20:platform?entry.s+10:view==='curve'?entry.s-94:view==='cab'?entry.s-143:view==='exit'?exit.s+8:entry.s-18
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
      interiors.update(camera.position)
      bores.update(camera.position)
      if((3*i)%hz===0){
        renderer.render(scene,camera)
        frames.push(renderer.domElement.toDataURL())
      }
    }
    return frames
  }
}
