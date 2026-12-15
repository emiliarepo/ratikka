import * as T from 'three'
import {createStations,type Station} from '../src/metro/stations/index.js'
import {stationFrame} from '../src/metro/stations/frame.js'

export function setup(stations:Station[],quality:'light'|'high'){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,16/9,.065,8000)
  const renderer=new T.WebGLRenderer({antialias:true,logarithmicDepthBuffer:true,preserveDrawingBuffer:true})
  renderer.toneMapping=T.NeutralToneMapping
  renderer.setSize(960,540)
  renderer.setClearColor(0x101217)
  document.body.replaceChildren(renderer.domElement)
  const interiors=createStations(stations,quality)
  scene.add(interiors.group)
  interiors.group.updateMatrixWorld()
  for(const station of stations){
    const {world,length,half}=stationFrame(station)
    const room=interiors.group.getObjectByName(station.fi)!
    function clear(a:T.Vector3,b:T.Vector3){
      const ray=new T.Raycaster(a,b.clone().sub(a).normalize(),0,a.distanceTo(b))
      const [hit]=ray.intersectObject(room)
      if(hit)throw new Error(station.fi+' obstructed at '+hit.point.toArray())
    }
    for(const {landing} of station.entrances){
      const a=new T.Vector3(...landing)
      clear(a.clone().add(new T.Vector3(0,.01,0)),a.clone().add(new T.Vector3(0,2.1,0)))
      for(const {x,z,radius} of interiors.obstacles){
        if(Math.hypot(a.x-x,a.z-z)<radius+.5)throw new Error(station.fi+' blocked entrance')
      }
    }
    for(const s of [-1,1]){
      for(const offset of [.08,1.68,3.28,-.4,-1.7,-3]){
        const train=offset>0
        for(const y of train?[-1.09,.1,1.6,2.6,4.14]:[.05,1,2.1]){
          const edge=(x:number)=>new T.Vector3(...world([x,y,s*(half(x)+offset)]))
          clear(edge(train?-1:.32),edge(length-(train?-1:.32)))
        }
      }
    }
  }
  return (i:number,s:number,view:string,hz:number)=>{
    const station=stations[i],frame=stationFrame(station)
    const {half,world,length}=frame
    const [u,,v]=frame.local(station.entrances[s<0?0:1].landing)
    for(let step=0;step<=hz;step++){
      const x=length/2-s*(8-step/hz*4)
      if(view==='exit'){
        const dir=u<length/2?-1:1
        camera.position.set(...world([u-dir*(10-step/hz*4),1.6,v]))
        camera.lookAt(...world([u,1.7,v]))
      }else if(view==='train'){
        camera.position.set(...world([x,1.55,s*(half(x)+1.68)]))
        camera.lookAt(...world([x+s*4,1.65,s*(half(x)-6)]))
      }else{
        camera.position.set(...world([x,1.65,s*(half(x)-2.4)]))
        camera.lookAt(...world([x+s*16,1.7,s*(half(x)-1.5)]))
      }
      interiors.update(camera.position)
    }
    renderer.render(scene,camera)
    return {calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}
  }
}
