import {Color,Group,HemisphereLight,PerspectiveCamera,Scene,WebGLRenderer} from 'three'
import {alignment} from '../bore/alignment.js'
import {metroCamera} from '../camera.js'
import type {MetroData,MetroDirection} from '../data.js'
import {metroFleet} from '../fleet.js'
import {buildItisPlatforms} from '../itakeskus/platform.js'
import type {MetroStart} from '../journey.js'
import {Batch} from '../stations/frame.js'
import type {JourneyInput} from '../../core/session.js'
import {branchGame} from './game.js'
import {groundMesh,type Surroundings} from './ground.js'
import {room} from './room.js'

export function branchTracks(directions:MetroDirection[],layer:Group,structures=true){
  for(const d of directions){
    const path=alignment({id:d.id,points:d.points,stops:[]},[])
    const solid=new Batch(path.world),box=solid.box.bind(solid)
    for(const section of d.corridorSections??[]){
      const count=Math.ceil((section.toS-section.fromS)/3),step=(section.toS-section.fromS)/count
      if(structures&&section.kind==='bridge'){
        const span=section.toS-section.fromS
        const piers=Math.floor(span/42)
        for(let i=1;i<=piers;i++){
          const s=section.fromS+span*i/(piers+1)
          const base=-path.railPose(s).y-.4
          box(s,base,0,1.48,-1.35-base,1.4,0x96948c)
          box(s,-1.78,0,1.65,.43,4.4,0xa8a496)
        }
      }
      for(let i=0;i<count;i++){
        const s=section.fromS+(i+.5)*step
        const atStation=d.stops.some(t=>Math.abs(t.s-s)<(t.station==='1000117'?117:86))
        box(s,-.5,0,step,.26,4.2,0x574e49)
        for(let j=-2;j<=2;j++)box(s+step*j/5,-.24,0,.2,.1,2.52,0x908781)
        for(const side of [-1,1]){
          box(s,-.14,side*.762,step,.14,.085,0xc0bdbc)
          if(!structures)continue
          if(section.kind==='covered'&&!atStation){
            box(s,-.4,side*2.35,step,5.45,.16,0x403f43)
            if(i%4===0)box(s,3.54,side*2.21,.95,.1,.16,0xffe6bb)
          }
        }
        if(structures&&section.kind==='bridge'){
          box(s,-1.35,0,step,.86,4.8,0x938f86)
          box(s,-.5,2.28,step,1.3,.12,0xa9a7a5)
        }
        if(structures&&section.kind==='covered'&&!atStation)box(s,4.96,0,step,.2,4.72,0x2d2b2e)
      }
    }
    solid.finish(layer)
  }
}

export function localScene(data:MetroData&{surroundings?:Surroundings},canvas:HTMLCanvasElement){
  const renderer=new WebGLRenderer({canvas,antialias:true})
  const scene=new Scene(),layer=new Group(),camera=new PerspectiveCamera(66,1,.04,1800)
  scene.background=new Color(0xb8d3e4)
  scene.add(layer,new HemisphereLight(0xfffaf1,0x999ca5,2))
  const {journey,layouts}=branchGame(data)
  const fleet=metroFleet(journey,layer,'light',1),view=metroCamera(journey,camera,{fov:66})
  const rooms=layouts.map(layout=>room(layout))
  for(const r of rooms)layer.add(r.group)
  buildItisPlatforms(layer,'light')
  branchTracks(data.directions,layer)
  if(data.surroundings)layer.add(groundMesh(data.surroundings))
  function start(options:MetroStart){
    journey.start(options)
    view.reset()
  }
  function frame(dt=0,input:JourneyInput={}){
    const speed=journey.train?.speed??0
    journey.advance(dt,input)
    for(const r of rooms)r.update()
    const {own}=fleet.updateCars()
    if(own)fleet.desk(own,view.view,dt,speed)
    view.frame(canvas.width/canvas.height,own,dt,false)
    renderer.render(scene,camera)
  }
  return {journey,layouts,start,frame,view,resize:(w:number,h:number)=>renderer.setSize(w,h,false)}
}
